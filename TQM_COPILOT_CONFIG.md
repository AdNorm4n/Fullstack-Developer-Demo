# TQM Copilot Configuration Guide

This SharePoint application has been configured for **TQM Copilot** (Total Quality Management). Follow these steps to complete the configuration.

## Generated IDs (Already Set)

The following unique IDs have been generated for this TQM Copilot deployment:

- **Solution ID**: `SECRETS`
- **Feature ID**: `SECRETS`
- **Component ID**: `SECRETS`

These are different from the HR Copilot, so both can be deployed independently.

## Required Configuration Values

You need to update the following file with your TQM Copilot details:

📁 **File**: `sharepoint/assets/elements.xml`

### 1. Azure AD App Registration

**appClientId**: `YOUR_AZURE_APP_CLIENT_ID_HERE`
- This is the Application (client) ID from your Azure AD App Registration
- Found in: Azure Portal > App registrations > Your TQM Copilot App > Overview

**tenantId**: `YOUR_AZURE_TENANT_ID_HERE`
- Your Microsoft 365 tenant ID
- Found in: Azure Portal > Azure Active Directory > Overview > Tenant ID

### 2. Power Platform Environment

**environmentId**: `YOUR_POWER_PLATFORM_ENVIRONMENT_ID_HERE`
- Format: `Default-{tenantId}` or your specific environment ID
- Found in: Power Platform Admin Center > Environments > Your Environment > Details

### 3. Copilot Studio Agent Details

**agentIdentifier**: `YOUR_TQM_COPILOT_AGENT_NAME_HERE`
- This is your agent's name/identifier from Copilot Studio
- Format: Usually like `cr68a_tqmAgent` or similar
- Found in: Copilot Studio > Your TQM Agent > Settings > Agent details

**directConnectUrl**: `YOUR_TQM_COPILOT_DIRECT_CONNECT_URL_HERE`
- The direct connect URL for your TQM Copilot agent
- Format: `https://{environment}.environment.api.powerplatform.com/copilotstudio/dataverse-backed/authenticated/bots/{agentIdentifier}/conversations?api-version=2022-03-01-preview`
- Found in: Copilot Studio > Your TQM Agent > Settings > Channels > Direct Line

### 4. Display Settings (Optional)

**agentTitle**: `TQM Copilot - Your Quality Management Assistant`
- You can change this to any title you prefer

**headerBackgroundColor**: `white`
- Customize the header background color

**showTyping**: `true`
- Show typing indicators when the bot is responding

## Step-by-Step Configuration

### Step 1: Get Azure AD App Details
1. Go to [Azure Portal](https://portal.azure.com)
2. Navigate to **Azure Active Directory** > **App registrations**
3. Find or create your TQM Copilot app registration
4. Copy the **Application (client) ID** → Use for `appClientId`
5. Copy the **Directory (tenant) ID** → Use for `tenantId`

### Step 2: Configure API Permissions
Ensure your Azure AD app has these permissions:
- Microsoft Graph: `User.Read`
- Copilot Studio: Appropriate permissions for agent access

### Step 3: Get Copilot Studio Details
1. Go to [Copilot Studio](https://copilotstudio.microsoft.com)
2. Open your TQM Copilot agent
3. Go to **Settings** > **Channels**
4. Enable **Direct Line** channel
5. Copy the agent identifier and direct connect URL

### Step 4: Update elements.xml
Replace all placeholder values in:
```
sharepoint/assets/elements.xml
```

### Step 5: Build and Deploy
```powershell
# Clean previous build
gulp clean

# Build the solution
gulp bundle --ship

# Package the solution
gulp package-solution --ship
```

The package will be created at:
```
sharepoint/solution/tqm-copilot.sppkg
```

### Step 6: Deploy to SharePoint
1. Go to your SharePoint App Catalog
2. Upload `tqm-copilot.sppkg`
3. Check "Make this solution available to all sites"
4. Deploy the solution

## Testing

After deployment, the TQM Copilot should appear as a floating robot icon in the bottom-right corner of SharePoint pages.

## Troubleshooting

- **Bot doesn't appear**: Check browser console for errors, verify all IDs are correct
- **Authentication errors**: Verify Azure AD app permissions and tenant ID
- **Bot doesn't respond**: Check the `directConnectUrl` and agent identifier

## Current vs Previous Configuration

This TQM Copilot has different IDs from the HR Copilot:
- Different Solution ID (won't conflict when deployed)
- Different Component ID (can run simultaneously)
- Different agent identifier and connection URL
- Different display name and branding

Both solutions can be deployed to the same SharePoint tenant without conflicts.
