import { PublicClientApplication, InteractionRequiredAuthError } from '@azure/msal-browser';

export interface IAuthSettings {
  appClientId: string;
  tenantId: string;
  currentUserLogin?: string;
  redirectUri?: string;
  isMobile?: boolean;
}

function isMobileDevice(): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768;
}

export async function acquireToken(settings: IAuthSettings): Promise<string | undefined> {
  if (!settings?.appClientId || !settings?.tenantId) {
    return undefined;
  }

  const isMobile = settings.isMobile ?? isMobileDevice();
  const redirectUri = settings.redirectUri || window.location.origin;
  
  console.log('Acquiring token for:', { isMobile, redirectUri });

  const msalInstance = new PublicClientApplication({
    auth: {
      clientId: settings.appClientId,
      authority: `https://login.microsoftonline.com/${settings.tenantId}`,
      redirectUri: redirectUri,
      navigateToLoginRequestUrl: true
    },
    cache: {
      cacheLocation: isMobile ? "sessionStorage" : "localStorage",
      storeAuthStateInCookie: isMobile
    }
  });

  await msalInstance.initialize();
  
  // Handle redirect response on page load (important for mobile)
  try {
    const redirectResponse = await msalInstance.handleRedirectPromise();
    if (redirectResponse?.accessToken) {
      console.log('Token acquired from redirect response');
      return redirectResponse.accessToken;
    }
  } catch (redirectError) {
    console.log('Redirect handling error:', redirectError);
  }
  
  const scopes = ['https://api.powerplatform.com/.default'];

  try {
    const accounts = await msalInstance.getAllAccounts();
    let userAccount = null;

    if (!accounts || accounts.length === 0) {
      console.log("No users are signed in");
    } else if (accounts.length > 1 && settings.currentUserLogin) {
      userAccount = accounts.find(account => 
        account.username.toLowerCase() === settings.currentUserLogin?.toLowerCase()
      ) || null;
    } else {
      userAccount = accounts[0];
    }

    if (userAccount) {
      const accessTokenRequest = {
        scopes: scopes,
        account: userAccount
      };

      try {
        const response = await msalInstance.acquireTokenSilent(accessTokenRequest);
        console.log('Token acquired via acquireTokenSilent');
        return response.accessToken; 
      } catch (errorInternal) {
        console.log('acquireTokenSilent failed:', errorInternal);
        // Fall through to try SSO
      }
    }

    // Only reach here if no account or acquireTokenSilent failed
    const ssoRequest = {
      scopes: scopes,
      loginHint: settings.currentUserLogin,
      redirectUri: redirectUri
    };

    try {
      const response = await msalInstance.ssoSilent(ssoRequest);
      console.log('Token acquired via ssoSilent');
      return response.accessToken;
    } catch (silentError) {
      console.log('ssoSilent failed:', silentError);
      if (silentError instanceof InteractionRequiredAuthError) {
        try {
          // Use redirect flow for mobile devices (more reliable)
          if (isMobile) {
            console.log('Using redirect flow for mobile');
            await msalInstance.loginRedirect(ssoRequest);
            // After redirect, the page will reload and token will be available
            return undefined;
          } else {
            // Use popup for desktop
            const response = await msalInstance.loginPopup(ssoRequest);
            console.log('Token acquired via loginPopup');
            return response.accessToken;
          }
        } catch (interactionError) {
          console.log('Interactive login failed:', interactionError);
          return undefined;
        }
      }
      return undefined;
    }
  } catch (e) {
    console.error('Token acquisition error', e);
    return undefined;
  }
}
