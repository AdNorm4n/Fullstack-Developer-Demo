import { Log } from "@microsoft/sp-core-library";
import {
  BaseApplicationCustomizer,
  PlaceholderContent,
  PlaceholderName,
  ApplicationCustomizerContext,
} from "@microsoft/sp-application-base";
import * as React from "react";
import * as ReactDOM from "react-dom";
import * as strings from "SidebarAgentApplicationCustomizerStrings";
import SidePanel from "./components/SidePanel/SidePanel";
import {
  ISidebarAgentApplicationCustomizerProperties,
  ISidebarAgentState,
} from "./models/ISidebarAgentProperties";
import robotGif from "./assets/safetybot.gif";

const LOG_SOURCE: string = "SidebarAgentApplicationCustomizer";

/* ============================
   Helper: Detect SharePoint Mobile App
============================ */
function isSharePointMobileApp(): boolean {
  const userAgent = navigator.userAgent || '';
  // SharePoint mobile app has "SharePoint" in user agent
  // but we want to exclude regular mobile browsers
  return /SharePoint/i.test(userAgent) && !/Safari|Chrome|Firefox|Edge/i.test(userAgent);
}

/* ============================
   SidebarAgentComponent
============================ */

class SidebarAgentComponent extends React.Component<
  {
    properties: ISidebarAgentApplicationCustomizerProperties;
    context: ApplicationCustomizerContext;
  },
  ISidebarAgentState
> {
  constructor(props: {
    properties: ISidebarAgentApplicationCustomizerProperties;
    context: ApplicationCustomizerContext;
  }) {
    super(props);

    const user = props.context?.pageContext?.user;

    this.state = {
      isPanelOpen: false,
      currentUserLogin: user ? user.loginName || user.email : undefined,
      chatKey: 0,
    };
  }

  private _togglePanel = (): void => {
    this.setState({ isPanelOpen: !this.state.isPanelOpen });
  };

  private _onPanelDismiss = (): void => {
    this.setState({ isPanelOpen: false });
  };

  private _startNewConversation = (): void => {
    this.setState((prevState) => ({
      chatKey: prevState.chatKey + 1,
    }));
  };

  private _getBaseUrl = (): string => {
    const context = this.props.context;
    if (context?.pageContext?.web?.absoluteUrl) {
      return context.pageContext.web.absoluteUrl;
    }
    return window.location.origin;
  };

  public render(): React.ReactElement {
    const { isPanelOpen } = this.state;
    const { properties } = this.props;

    // Hide chatbot in SharePoint mobile app
    if (isSharePointMobileApp()) {
      return <div />;
    }

    const agentTitle =
      properties.agentTitle || "TQM Copilot - Your Quality Management Assistant";

    const hasRequiredProps =
      properties.appClientId &&
      properties.tenantId &&
      (properties.directConnectUrl ||
        (properties.agentIdentifier && properties.environmentId));

    if (!hasRequiredProps) {
      return (
        <div
          style={{ padding: "10px", background: "#f3f2f1", color: "#d83b01" }}
        >
          <strong>Configuration Error:</strong> Missing required properties.
        </div>
      );
    }

    return (
      <div>
        {/* ============================
            FLOATING GIF BUTTON
        ============================ */}
        {/* Show button on both desktop and mobile */}
        {(
          <div
            style={{
              position: "fixed",
              bottom: "20px",
              right: "20px",
              zIndex: 9999,
            }}
          >
            <button
              onClick={this._togglePanel}
              aria-label={`Open ${agentTitle}`}
              style={{
                background: "transparent",
                border: "none",
                borderRadius: "50%",
                width: "90px",
                height: "90px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.1s ease",
                opacity: isPanelOpen ? 0 : 1,
                pointerEvents: isPanelOpen ? "none" : "auto",
              }}
            >
              <img
                src={robotGif}
                alt={agentTitle}
                style={{ width: "90px", height: "90px" }}
              />
            </button>
          </div>
        )}

        {/* ============================
            SIDE PANEL
        ============================ */}
        <SidePanel
          isOpen={isPanelOpen}
          properties={properties}
          currentUserLogin={this.state.currentUserLogin}
          baseUrl={this._getBaseUrl()}
          onDismiss={this._onPanelDismiss}
          onNewConversation={this._startNewConversation}
          chatKey={this.state.chatKey}
        />
      </div>
    );
  }
}

/* ============================
   Application Customizer
============================ */

export default class SidebarAgentApplicationCustomizer extends BaseApplicationCustomizer<ISidebarAgentApplicationCustomizerProperties> {
  private _topPlaceholder?: PlaceholderContent;
  private _reactContainer?: HTMLDivElement;

  public onInit(): Promise<void> {
    Log.info(LOG_SOURCE, `Initialized ${strings.Title}`);

    this.context.placeholderProvider.changedEvent.add(
      this,
      this._renderPlaceholders
    );

    this._renderPlaceholders();
    return Promise.resolve();
  }

  private _renderPlaceholders(): void {
    if (!this._topPlaceholder) {
      this._topPlaceholder = this.context.placeholderProvider.tryCreateContent(
        PlaceholderName.Top,
        { onDispose: this._onDispose }
      );

      if (!this._topPlaceholder) {
        Log.warn(LOG_SOURCE, "Top placeholder not available.");
        return;
      }

      if (this._topPlaceholder.domElement) {
        this._topPlaceholder.domElement.innerHTML = "";

        this._reactContainer = document.createElement("div");
        this._topPlaceholder.domElement.appendChild(this._reactContainer);

        const componentElement: React.ReactElement = React.createElement(
          SidebarAgentComponent,
          {
            properties: this.properties,
            context: this.context,
          }
        );

        ReactDOM.render(componentElement, this._reactContainer);
      }
    }
  }

  private _onDispose = (): void => {
    if (this._reactContainer) {
      try {
        ReactDOM.unmountComponentAtNode(this._reactContainer);
      } catch {
        /* noop */
      }
      this._reactContainer = undefined;
    }

    Log.info(LOG_SOURCE, "Disposed Top placeholder content.");
  };
}
