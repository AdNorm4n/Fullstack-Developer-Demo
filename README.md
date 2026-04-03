<<<<<<< README.md
# Enterprise AI-Enabled Platform for Microsoft 365

![Architecture](./images/agent%20sidepanel.png)

## Table of Contents
- [Problem Statement](#problem-statement)
- [Architecture Overview](#architecture-overview)
- [Key Design Decisions](#key-design-decisions)
- [Deployment Approach](#deployment-approach)
- [Trade-offs and Assumptions](#trade-offs-and-assumptions)
- [Repository Structure](#repository-structure)
- [Getting Started](#getting-started)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Documentation](#documentation)

---

## Problem Statement

### Business Challenge
Modern enterprises need intelligent, context-aware assistants integrated directly into their Microsoft 365 ecosystem to:
- **Increase Productivity**: Reduce time spent searching for information across SharePoint, OneDrive, and Teams
- **Enable Self-Service**: Allow employees to get instant answers without waiting for support
- **Automate Workflows**: Streamline repetitive business processes like approvals and notifications
- **Maintain Security**: Ensure enterprise-grade security and compliance with data residency requirements
- **Scale Efficiently**: Support thousands of concurrent users with minimal latency

### Solution Requirements
1. **AI-Powered Assistants**: Embed Copilot Studio agents in SharePoint and Teams with single sign-on
2. **Workflow Automation**: Integrate with Power Automate for business process automation
3. **Enterprise APIs**: Securely connect to Microsoft Graph and third-party enterprise systems
4. **Cloud-Native**: Deploy using Azure serverless technologies (Functions, Cosmos DB, SQL)
5. **DevOps Ready**: CI/CD pipelines with automated testing and deployment slots
6. **Observability**: Comprehensive monitoring, alerting, and cost tracking

---

## Architecture Overview

### High-Level System Design

```
┌─────────────────── PRESENTATION LAYER ───────────────────┐
│  SharePoint (SPFx)  │  Teams  │  Power Apps  │  Mobile   │
└────────────────────┴─────────┴──────────────┴────────────┘
                              │
                   ┌──────────▼──────────┐
                   │   Azure API         │
                   │   Management        │
                   │   (Gateway)         │
                   └──────────┬──────────┘
                              │
    ┌─────────────────────────┼─────────────────────────┐
    │                         │                         │
┌───▼────┐         ┌─────────▼──────────┐      ┌──────▼─────┐
│ Azure  │         │  Copilot Studio    │      │   Power    │
│Functions│         │  Agents (SSO)      │      │  Automate  │
└───┬────┘         └─────────┬──────────┘      └──────┬─────┘
    │                        │                         │
    └────────────────────────▼─────────────────────────┘
                             │
    ┌────────────────────────┼────────────────────────┐
    │                        │                        │
┌───▼────┐         ┌────────▼────────┐      ┌───────▼──────┐
│ Azure  │         │ Microsoft       │      │  Enterprise  │
│OpenAI  │         │ Graph API       │      │  APIs        │
└───┬────┘         └────────┬────────┘      └───────┬──────┘
    │                       │                        │
    └───────────────────────▼────────────────────────┘
                            │
    ┌───────────────────────┼───────────────────────┐
    │                       │                       │
┌───▼───┐         ┌────────▼────────┐   ┌─────────▼────┐
│Cosmos │         │  Azure SQL      │   │    Blob      │
│  DB   │         │  Database       │   │   Storage    │
└───────┘         └─────────────────┘   └──────────────┘
```

### Component Architecture

**Frontend (SharePoint Framework)**
- React 17 + TypeScript
- Fluent UI components
- BotFramework WebChat with Fluent theme
- MSAL.js for authentication
- Responsive design (desktop & mobile)

**Backend (Azure Functions - Node.js 20)**
- `/api/chat` - AI conversation handling
- `/api/documents` - Microsoft Graph search
- `/api/analytics` - Usage tracking
- `/api/workflows` - Power Automate integration

**AI Services**
- Azure OpenAI (GPT-4) for conversational AI
- text-embedding-ada-002 for semantic search
- Copilot Studio for pre-built agent templates

**Data Layer**
- Azure Cosmos DB (serverless) - Conversation history, analytics
- Azure SQL Database - User profiles, config, audit logs
- Azure Blob Storage - Document uploads

**Integration**
- Microsoft Graph API - SharePoint, Teams, OneDrive access
- Power Automate - Workflow orchestration
- Custom REST APIs - Third-party systems

For detailed architecture documentation, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Key Design Decisions

### 1. **Serverless-First Architecture**

**Decision**: Use Azure Functions (Consumption plan for dev, Premium for prod) instead of always-on VMs or App Service.

**Rationale**:
- **Cost Efficiency**: Pay only for execution time (dev: ~$31/month vs $150+ for App Service)
- **Auto-Scaling**: Handles 0 to 200+ concurrent users without manual intervention
- **Zero Maintenance**: No OS patching or infrastructure management
- **Cold Start Mitigation**: Premium plan with pre-warmed instances in production

**Trade-off**: Cold starts in development (2-3s initial delay) vs always-on availability.

### 2. **Cosmos DB for Conversation State**

**Decision**: Use Cosmos DB (serverless, NoSQL) for chat history instead of SQL.

**Rationale**:
- **Low Latency**: Single-digit millisecond reads globally
- **Flexible Schema**: Conversation structure evolves without schema migrations
- **Partition Key Strategy**: `userId` ensures even distribution and fast queries
- **TTL Support**: Auto-delete old conversations after 90 days (compliance)

**Trade-off**: Higher cost per GB (~$0.25/GB) vs SQL ($0.12/GB), but dramatic speed improvement for conversation retrieval.

### 3. **Hybrid Database Strategy**

**Decision**: SQL for structured data (users, config), Cosmos for unstructured (conversations).

**Rationale**:
- **SQL Benefits**: ACID transactions for critical data, mature RBAC, mature tooling
- **Cosmos Benefits**: Flexible schema, horizontal scaling, multi-region writes
- **Cost Optimization**: Store high-volume transactional data in lower-cost SQL

**Example**: User profile updates need ACID (SQL), but billions of chat messages need scale (Cosmos).

### 4. **Managed Identity over Secrets**

**Decision**: Use Azure Managed Identity for service-to-service authentication.

**Rationale**:
- **Zero Secrets in Code**: No connection strings or API keys in codebase
- **Automatic Rotation**: Credentials managed by Azure, rotated automatically
- **Least Privilege**: RBAC at resource level (Function App → Key Vault Secrets User)

**Implementation**: Function App system-assigned identity granted specific roles (Cosmos Data Contributor, Key Vault Secrets User, Storage Blob Contributor).

### 5. **Deployment Slots for Zero-Downtime**

**Decision**: Use staging slots for production deployments.

**Workflow**:
1. Deploy new version to `staging` slot
2. Run smoke tests against staging
3. Manual approval gate
4. Swap `staging` → `production` (instantaneous)
5. If issues: swap back (rollback in seconds)

**Rationale**: Eliminates downtime and provides instant rollback capability.

### 6. **AI Token Management**

**Decision**: Implement token counting, caching, and context truncation.

**Rationale**:
- **Cost Control**: GPT-4 costs $0.03/1K prompt tokens + $0.06/1K completion tokens
- **Caching**: 1-hour TTL for common queries reduces cost by ~40%
- **Token Limits**: Auto-truncate context to stay within 8K token limit

**Example**: For 1M requests/month averaging 2K tokens:
- Without caching: $180/month
- With caching: $108/month (40% savings)

### 7. **Power Automate as Orchestration Layer**

**Decision**: Use Power Automate for workflows instead of building custom orchestration.

**Rationale**:
- **Low-Code**: Business users can modify workflows without developer involvement
- **Pre-built Connectors**: 600+ connectors to SaaS apps (SharePoint, Teams, Dynamics, SAP)
- **Built-in Approval**: Native approval workflows with mobile app support
- **Integration**: Citizen developers can extend the platform

**Trade-off**: Less control vs faster time-to-market and business user empowerment.

### 8. **Observability from Day One**

**Decision**: Integrate Application Insights, structured logging, and custom metrics.

**Implementation**:
- All API calls logged with correlation IDs
- Custom metrics: token usage, response time, error rates
- Dashboards: Power BI for business metrics, Azure Monitor for technical
- Alerts: Slack/Teams notifications for P0 incidents

**Rationale**: Proactive issue detection before users notice.

---

## Deployment Approach

### Deployment Architecture

```
┌─── GitHub Repository ───┐
│  code push to main      │
└───────────┬─────────────┘
            │
     ┌──────▼──────┐
     │   GitHub    │
     │   Actions   │  (CI/CD Pipeline)
     └──────┬──────┘
            │
    ┌───────┴───────┐
    │               │
    │  ┌─────────┐ │ ┌──────────┐
    │  │ Build   │ │ │ Security │
    │  │ & Test  │ │ │  Scan    │
    │  └─────────┘ │ └──────────┘
    │               │
    └───────┬───────┘
            │
    ┌───────▼────────┐
    │ Infrastructure │
    │ Deployment     │  (Bicep Templates)
    │ (IaC)          │
    └───────┬────────┘
            │
    ┌───────▼────────┐
    │  Deploy to     │
    │  Staging Slot  │
    └───────┬────────┘
            │
    ┌───────▼────────┐
    │  Smoke Tests   │
    │  on Staging    │
    └───────┬────────┘
            │
    ┌───────▼────────┐
    │     Manual     │
    │    Approval    │  (Production Gate)
    └───────┬────────┘
            │
    ┌───────▼────────┐
    │  Swap Staging  │
    │  to Production │
    └───────┬────────┘
            │
    ┌───────▼────────┐
    │   Run E2E      │
    │   Tests        │
    └────────────────┘
```

### Environment Strategy

| Environment | Purpose | Infrastructure | Deployment Trigger |
|-------------|---------|----------------|-------------------|
| **Development** | Feature testing | Basic tier, single region | Push to `develop` branch |
| **Staging** | Pre-production validation | Production-like config | Push to `main` branch (auto) |
| **Production** | Live users | Premium tier, multi-region | Manual approval after staging |

### Deployment Steps

1. **Infrastructure Deployment** (Bicep)
   ```bash
   az deployment group create \
     --resource-group rg-enterprise-ai-platform-prod \
     --template-file infrastructure/main.bicep \
     --parameters infrastructure/parameters.prod.json
   ```

2. **Database Migration**
   ```bash
   sqlcmd -S server.database.windows.net \
     -d EnterpriseAI \
     -i database/sql/schema.sql
   ```

3. **Backend Deployment**
   ```bash
   cd backend
   npm ci
   npm run build
   func azure functionapp publish enterprise-ai-platform-api-prod --slot staging
   ```

4. **Frontend Deployment** (SPFx)
   ```bash
   gulp bundle --ship
   gulp package-solution --ship
   # Upload .sppkg to SharePoint App Catalog
   ```

5. **Configuration**
   ```bash
   # Secrets to Key Vault
   az keyvault secret set --vault-name kv-name --name AZURE-OPENAI-API-KEY --value "key"
   ```

6. **Verification**
   ```bash
   # Run smoke tests
   ./scripts/smoke-test.sh https://app-staging.azurewebsites.net
   ```

7. **Production Swap**
   ```bash
   az functionapp deployment slot swap \
     --resource-group rg-name \
     --name app-name \
     --slot staging
   ```

### Continuous Deployment

**GitHub Actions Workflow** (`.github/workflows/ci-cd.yml`):
- **Trigger**: Push to `main` or `develop`
- **Jobs**:
  1. Build backend & frontend
  2. Run unit tests
  3. Security scan (npm audit, Trivy)
  4. Deploy infrastructure (Bicep validation)
  5. Deploy to staging
  6. Run integration tests
  7. **Manual approval gate** (production only)
  8. Swap to production
  9. Post-deployment smoke tests

**Alternative: Azure DevOps Pipelines** (YAML template also provided).

### Rollback Procedure

**Automated Rollback**:
```bash
# Swap production back to previous version
az functionapp deployment slot swap \
  --resource-group rg-enterprise-ai-platform-prod \
  --name enterprise-ai-platform-api-prod \
  --slot production \
  --target-slot staging
```

**Database Rollback**:
```bash
# Point-in-time restore to before migration
az sql db restore \
  --resource-group rg-name \
  --server server-name \
  --name EnterpriseAI \
  --dest-name EnterpriseAI-Rollback \
  --time "2026-04-03T09:00:00Z"
```

---

## Trade-offs and Assumptions

### Trade-offs

#### 1. **Serverless vs Always-On**
| Aspect | Serverless (Chosen) | Always-On (Alternative) |
|--------|---------------------|-------------------------|
| **Cost** | $31/month (dev), $790/month (prod) | $150/month (dev), $1200/month (prod) |
| **Scaling** | Automatic (0-200 instances) | Manual or autoscale rules |
| **Cold Start** | 2-3s first request | None |
| **Maintenance** | Zero | OS patches, updates |

**Choice**: Serverless for cost and auto-scaling. Mitigate cold starts with Premium plan (pre-warmed instances) in production.

#### 2. **Cosmos DB vs SQL for Conversations**
| Aspect | Cosmos DB (Chosen) | SQL (Alternative) |
|--------|-------------------|-------------------|
| **Read Latency** | <10ms globally | 20-50ms (regional) |
| **Schema Flexibility** | JSON documents, no migrations | Fixed schema, migrations required |
| **Cost** | $50-100/month (moderate usage) | $20-30/month |
| **Query Language** | SQL-like (learning curve) | Standard SQL |

**Choice**: Cosmos DB for low latency and flexibility. Use SQL for structured data (users, config).

#### 3. **Power Automate vs Custom Orchestration**
| Aspect | Power Automate (Chosen) | Custom Code (Alternative) |
|--------|------------------------|---------------------------|
| **Development Speed** | Hours (low-code) | Weeks (full code) |
| **Maintainability** | Business users can modify | Requires developers |
| **Control** | Limited customization | Full control |
| **Cost** | $15/user/month (Premium) | Infrastructure + dev time |

**Choice**: Power Automate for business agility. Reserve custom code for performance-critical workflows.

#### 4. **SPFx Extension vs Teams App**
| Aspect | SPFx (Implemented) | Teams App (Alternative) |
|--------|-------------------|------------------------|
| **SharePoint Integration** | Native, sidebar panel | External iframe |
| **Deployment** | App Catalog | Teams Admin Center |
| **User Experience** | Seamless in SharePoint | Context switch to Teams |
| **Multi-Platform** | SharePoint only | Teams, Outlook, M365 |

**Choice**: SPFx for SharePoint-first organizations. Teams app template also provided for multi-platform scenarios.

### Assumptions

#### Business Assumptions
1. **User Base**: 1,000-10,000 users in production
2. **Query Volume**: 100,000-500,000 chat messages/month
3. **Availability SLA**: 99.9% uptime (8.76 hours downtime/year acceptable)
4. **Data Residency**: US-based deployment (change `location` parameter for EU, Asia)
5. **Compliance**: SOC 2, GDPR compliant (Azure built-in controls)

#### Technical Assumptions
1. **Azure Subscription**: Assumes access to:
   - Azure OpenAI (requires application approval)
   - Premium tier services (App Service P1v3, SQL S3)
   - Sufficient quota (200 Function instances, 10,000 Cosmos RU/s)
2. **Microsoft 365**: Assumes E3 or E5 licenses for Graph API access
3. **Network**: Public internet access (private endpoints optional, requires VNET)
4. **Authentication**: Azure AD as identity provider (no on-prem AD sync required)
5. **Browser Support**: Modern browsers only (Chrome, Edge, Firefox, Safari - last 2 versions)

#### Operational Assumptions
1. **DevOps Maturity**: Team familiar with Git, CI/CD, Infrastructure as Code
2. **Monitoring**: 24/7 on-call coverage for production incidents (optional: PagerDuty integration)
3. **Budget**: $1,000-1,500/month cloud spend (dev + prod, excluding Azure OpenAI token costs)
4. **Maintenance Window**: Saturday 2-4 AM for database migrations
5. **Training**: End users receive basic training on AI assistant capabilities

### Known Limitations

1. **Cold Starts**: Dev environment may take 2-3s to respond after inactivity
   - **Mitigation**: Premium plan in production eliminates this
   
2. **Token Limits**: GPT-4 context limited to 8,192 tokens
   - **Mitigation**: Auto-truncate and summarize long conversations

3. **Power Automate Rate Limits**: 100,000 actions/day on Premium connectors
   - **Mitigation**: Batch operations and implement exponential backoff

4. **Cosmos DB Consistency**: Session consistency (not strong consistency)
   - **Acceptable**: Chat history doesn't require strict ordering

5. **Single Region Deployment**: Default config deploys to one Azure region
   - **Future**: Multi-region deployment with Traffic Manager (documented)

### Future Enhancements

1. **Voice Integration**: Teams voice/video call transcription and AI summaries
2. **Mobile App**: Native iOS/Android apps using React Native
3. **Advanced Analytics**: Power BI embedded dashboards for admins
4. **Multi-Lingual Support**: Automatic translation using Azure Cognitive Services
5. **Compliance**: HIPAA configuration for healthcare customers

---

## Repository Structure

```
tqm-copilot-agent/
├── .github/
│   └── workflows/
│       └── ci-cd.yml                    # GitHub Actions pipeline
│
├── backend/                             # Azure Functions API
│   ├── src/
│   │   ├── functions/
│   │   │   ├── chat.ts                 # Chat endpoint
│   │   │   ├── documents.ts            # Document search
│   │   │   ├── analytics.ts            # Usage analytics
│   │   │   └── workflows.ts            # Power Automate webhooks
│   │   ├── services/
│   │   │   ├── chatService.ts          # AI conversation logic
│   │   │   ├── documentService.ts      # Graph API integration
│   │   │   ├── analyticsService.ts     # Cosmos DB analytics
│   │   │   └── workflowService.ts      # Workflow processing
│   │   ├── middleware/
│   │   │   ├── auth.ts                 # JWT validation
│   │   │   └── webhookAuth.ts          # Webhook signature
│   │   ├── config/
│   │   │   └── index.ts                # Configuration management
│   │   └── utils/
│   │       └── logger.ts               # Winston logging
│   ├── package.json
│   ├── tsconfig.json
│   ├── host.json
│   └── local.settings.json
│
├── src/                                 # SharePoint SPFx Extension
│   ├── extensions/
│   │   └── sidebarAgent/
│   │       ├── SidebarAgentApplicationCustomizer.tsx
│   │       ├── components/
│   │       │   ├── Chat/
│   │       │   │   ├── Chat.tsx        # BotFramework WebChat
│   │       │   │   └── acquireToken.ts # MSAL authentication
│   │       │   └── SidePanel/
│   │       │       └── SidePanel.tsx   # Sliding panel UI
│   │       └── models/
│   ├── index.ts
│   └── scss.d.ts
│
├── database/
│   ├── sql/
│   │   └── schema.sql                   # Azure SQL schema
│   └── README.md                        # Database documentation
│
├── infrastructure/                      # Infrastructure as Code
│   ├── main.bicep                       # Main Bicep template
│   ├── parameters.dev.json              # Dev environment params
│   ├── parameters.prod.json             # Prod environment params
│   └── README.md                        # Deployment guide
│
├── workflows/
│   └── POWER_AUTOMATE_EXAMPLES.md       # Power Automate flow examples
│
├── docs/
│   └── AI_INTEGRATION.md                # AI service integration guide
│
├── scripts/
│   └── smoke-test.sh                    # Deployment smoke tests
│
├── ARCHITECTURE.md                      # Detailed architecture
├── README.md                            # This file
├── TQM_COPILOT_CONFIG.md               # Configuration guide
├── package.json
└── tsconfig.json
```

---

## Getting Started

### Prerequisites

- **Azure Subscription** with OpenAI access
- **Microsoft 365** tenant (E3/E5)
- **Node.js 20+** and **npm**
- **Azure CLI** 2.50+
- **Git** for version control

### Quick Start (Development Environment)

1. **Clone the repository**
   ```bash
   git clone https://github.com/your-org/enterprise-ai-platform.git
   cd enterprise-ai-platform
   ```

2. **Deploy Azure infrastructure**
   ```bash
   cd infrastructure
   az login
   az group create --name rg-enterprise-ai-dev --location eastus
   az deployment group create \
     --resource-group rg-enterprise-ai-dev \
     --template-file main.bicep \
     --parameters parameters.dev.json
   ```

3. **Configure environment variables**
   ```bash
   cd ../backend
   cp local.settings.json.example local.settings.json
   # Edit local.settings.json with your Azure resource values
   ```

4. **Run backend locally**
   ```bash
   npm install
   npm run build
   npm start
   # API available at http://localhost:7071
   ```

5. **Build and deploy SPFx frontend**
   ```bash
   cd ..
   npm install
   gulp bundle --ship
   gulp package-solution --ship
   # Upload sharepoint/solution/*.sppkg to SharePoint App Catalog
   ```

6. **Test the solution**
   - Navigate to your SharePoint site
   - Add the app to your site
   - Chat interface appears in bottom-right corner

---

## Features

### Core Features

✅ **AI-Powered Chat Interface**
- Real-time conversation with GPT-4
- Context-aware responses based on Microsoft 365 content
- Conversation history persisted in Cosmos DB
- Streaming responses for better UX

✅ **Single Sign-On (SSO)**
- Seamless authentication using Azure AD
- No additional login required
- Token refresh handled automatically

✅ **Document Search**
- Semantic search across SharePoint and OneDrive
- Microsoft Graph integration
- Results ranked by relevance

✅ **Workflow Automation**
- Power Automate integration
- Document approval workflows
- Automated notifications to Teams
- Custom workflow triggers

✅ **Analytics & Monitoring**
- Usage tracking (requests, tokens, response time)
- Cost monitoring per user/department
- Power BI dashboards (optional)
- Application Insights integration

✅ **Enterprise Security**
- Role-based access control (RBAC)
- Data encryption at rest and in transit
- Audit logging for compliance
- Azure Key Vault for secrets management

### User Experience Features

- **Responsive Design**: Works on desktop, tablet, and mobile
- **Offline Support**: Queued requests when connection lost
- **Multi-Language**: i18n ready (English default)
- **Accessibility**: WCAG 2.1 AA compliant
- **Dark Mode**: Follows system theme

---

## Technology Stack

### Frontend
| Technology | Version | Purpose |
|------------|---------|---------|
| React | 17.0.1 | UI framework |
| TypeScript | 5.3.3 | Type safety |
| Fluent UI | 8.121.4 | Microsoft design system |
| BotFramework WebChat | 4.18.1 | Chat interface |
| MSAL Browser | 4.13.1 | Authentication |
| SPFx | 1.21.1 | SharePoint integration |

### Backend
| Technology | Version | Purpose |
|------------|---------|---------|
| Azure Functions | v4 | Serverless API |
| Node.js | 20 LTS | Runtime |
| TypeScript | 5.5.3 | Type safety |
| Azure OpenAI | API v2 | GPT-4 & embeddings |
| Azure SDK | Latest | Azure service clients |

### Data & Storage
| Service | SKU | Purpose |
|---------|-----|---------|
| Azure Cosmos DB | Serverless | Conversation history |
| Azure SQL Database | Standard S3 | User profiles, config |
| Azure Blob Storage | Standard LRS | Document uploads |
| Azure Cache for Redis | C1 | Session cache |

### DevOps & Monitoring
| Tool | Purpose |
|------|---------|
| GitHub Actions | CI/CD pipelines |
| Bicep | Infrastructure as Code |
| Application Insights | APM & logging |
| Azure Monitor | Alerting |

---

## Documentation

### Architecture & Design
- **[ARCHITECTURE.md](./ARCHITECTURE.md)** - Detailed architecture diagrams, data flows, security design
- **[TQM_COPILOT_CONFIG.md](./TQM_COPILOT_CONFIG.md)** - Configuration guide for Copilot Studio integration

### Development Guides
- **[docs/AI_INTEGRATION.md](./docs/AI_INTEGRATION.md)** - Azure OpenAI integration examples and best practices
- **[workflows/POWER_AUTOMATE_EXAMPLES.md](./workflows/POWER_AUTOMATE_EXAMPLES.md)** - Power Automate workflow templates

### Operations
- **[infrastructure/README.md](./infrastructure/README.md)** - Infrastructure deployment guide, cost estimates
- **[database/README.md](./database/README.md)** - Database schema documentation, migration procedures
- **[SECURITY.md](./SECURITY.md)** - Security architecture, compliance, threat model

### Testing
- **Unit Tests**: `backend/src/**/*.spec.ts`
- **Integration Tests**: `tests/integration/`
- **E2E Tests**: `tests/e2e/`

---

## Contributing

This repository demonstrates a complete fullstack solution for a hiring assessment. In a production scenario, contributions would follow:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Code Standards
- TypeScript strict mode enabled
- ESLint + Prettier for formatting
- Unit test coverage > 80%
- All secrets in Key Vault (never in code)

---

## Cost Estimation

### Monthly Costs (Production - 5,000 users)

| Resource | Usage | Cost |
|----------|-------|------|
| Azure Functions (P1v3) | 2 instances, always-on | $350 |
| Azure SQL (S3) | 100 DTU | $270 |
| Cosmos DB | 10M RU/s, 50GB | $75 |
| Azure OpenAI | 50M tokens/month | $1,500 |
| Storage (GRS) | 100GB | $5 |
| Application Insights | 50GB ingestion | $115 |
| **Total** | | **~$2,315/month** |

*Note: Azure OpenAI costs vary significantly based on token usage. Above estimate assumes average of 10K messages/day.*

### Cost Optimization Tips
1. Enable caching (40% token savings)
2. Use GPT-3.5-Turbo for simple queries
3. Implement token limits per user
4. Archive old Cosmos DB data to Blob Storage
5. Use Azure Reservations (30% savings on compute)

---

## Support & Contact

**Hiring Assessment Repository**
- **Candidate**: [Your Name]
- **Assessment Date**: April 2026
- **Repository**: https://github.com/your-username/enterprise-ai-platform

For production deployments, consider:
- Microsoft FastTrack assistance
- Azure Architecture Center best practices
- Professional services engagement

---

## License

This project is an educational demonstration for a hiring assessment. It showcases:
- ✅ End-to-end fullstack development
- ✅ Cloud-native architecture (Azure)
- ✅ AI integration (Azure OpenAI + Copilot Studio)
- ✅ Microsoft 365 ecosystem integration
- ✅ DevOps practices (CI/CD, IaC)
- ✅ Enterprise security and compliance

For production use, ensure:
- Azure OpenAI service approved by Microsoft
- Appropriate Microsoft 365 licenses (E3/E5)
- Security review and penetration testing
- Legal review of data processing agreements

---

## Acknowledgments

- **Microsoft**: Copilot Studio, Azure OpenAI, SharePoint Framework
- **React Community**: React, TypeScript ecosystem
- **Azure SDK Team**: Excellent TypeScript SDKs
- **Open Source Contributors**: botframework-webchat, fluent-ui

---

**Built with ❤️ as a comprehensive fullstack demonstration**
- **[BotFramework-WebChat with Fluent UI Theme](https://github.com/microsoft/BotFramework-WebChat#experimental-fluent-ui-theme-pack)**: Renders the chat interface with Microsoft 365 styling
- **SharePoint Framework**: Enables deployment as a site-wide extension
- **[Tenant Graph Grounding](https://learn.microsoft.com/en-us/microsoft-copilot-studio/knowledge-copilot-studio#tenant-graph-grounding)**: Allows the agent to search and access Microsoft 365 content

## Setup Instructions

### Step 1: Configure App Registration

This step requires permissions to create application identities in your Azure tenant. For this sample, create a Native Client Application Identity (no secrets required):

1. **Open Azure Portal**
   - Navigate to [portal.azure.com](https://portal.azure.com)
   - Go to **Azure Active Directory** (Entra ID)

2. **Create a new App Registration**
   - Click **App registrations** → **New registration**
   - Provide a **Name** (e.g., "SharePoint Copilot Studio Agent")
   - Choose **"Accounts in this organization directory only"**
   - Under **Redirect URI**:
     - Select **"Single-page application"** from the platform dropdown
     - Enter your first SharePoint site URL without the trailing slash (e.g., `https://contoso.sharepoint.com/sites/mysite`)
   - Click **Register**

3. **Configure Authentication - Add SharePoint URLs**
   - Go to **Authentication** in the Manage section
   - Under **Single-page application**, add redirect URIs:
     - `https://localhost:4321` (only if you plan to test locally - this is the default SPFx port)
     - For each SharePoint site where you'll deploy the extension, add:
       - The site URL **without** trailing slash (e.g., `https://contoso.sharepoint.com/sites/mysite`)
   - Under **Implicit grant and hybrid flows**, ensure both checkboxes are **unchecked** (SPAs use PKCE flow)
   - Click **Save**

   **Example for multiple sites:**
   ```
   https://localhost:4321 (for local testing - default SPFx port)
   https://contoso.sharepoint.com/sites/hr
   https://contoso.sharepoint.com/sites/finance
   https://contoso.sharepoint.com/sites/it
   ```

4. **Configure API Permissions**
   - In your new application, go to **API Permissions** in the Manage section
   - Click **Add Permission**
   - In the side panel, click the **APIs my organization uses** tab
   - Search for **"Power Platform API"** or use the GUID `8578e004-a5c6-46e7-913e-12f58912df43`
   - Under **Delegated permissions**, expand **CopilotStudio** and check:
     - `CopilotStudio.Copilots.Invoke`
   - Click **Add Permissions**
   - (Optional) Click **Grant admin consent** for your organization

5. **Note Required Values**
   - On the **Overview** page, copy and save:
     - **Application (client) ID** (e.g., `12345678-1234-1234-1234-123456789012`)
     - **Directory (tenant) ID** (e.g., `87654321-4321-4321-4321-210987654321`)

> [!NOTE] 
> If you don't see "Power Platform API" in the list, you need to add it to your tenant first. See [Power Platform API Authentication](https://learn.microsoft.com/en-us/power-platform/admin/programmability-authentication) and follow Step 2 to add the API.

### Step 2: Get Copilot Studio Configuration

1. Open your Copilot Studio environment
2. Navigate to your published agent
3. Ensure the agent is configured with ['Authenticate with Microsoft'](https://learn.microsoft.com/en-us/microsoft-copilot-studio/configuration-end-user-authentication#authenticate-with-microsoft)
4. Optionally enable [tenant graph grounding](https://learn.microsoft.com/en-us/microsoft-copilot-studio/knowledge-copilot-studio#tenant-graph-grounding) for Microsoft 365 content access
5. Collect the required configuration values using one of these methods:

   **Option A: Get Direct Connect URL (Recommended)**
   - Go to **Channels** → **Web app**
   - Under **Microsoft 365 Agents SDK**, copy the **Connection string**
   - This will look like: `https://xxxxxxx.07.environment.api.powerplatform.com/...`

   **Option B: Get Environment ID and Agent Identifier**
   - Go to **Settings** → **Advanced** → **Metadata**
   - Copy the following values:
     - **Environment ID**
     - **Schema name** (this is your Agent Identifier, e.g., `cr770_myAgent`)

### Step 3: Clone the Repository

```bash
git clone https://github.com/microsoft/CopilotStudioSamples.git
cd CopilotStudioSamples/SSOSamples/SharePointSSOAppCustomizer
```

### Step 4: Configure the Extension

1. Open `sharepoint/assets/elements.xml` in your editor
2. Update the `ClientSideComponentProperties` with your values:

```xml
ClientSideComponentProperties="{
    &quot;appClientId&quot;: &quot;YOUR_APP_CLIENT_ID&quot;,
    &quot;tenantId&quot;: &quot;YOUR_TENANT_ID&quot;,
    &quot;environmentId&quot;: &quot;YOUR_ENVIRONMENT_ID&quot;,
    &quot;agentIdentifier&quot;: &quot;YOUR_AGENT_IDENTIFIER&quot;,
    &quot;directConnectUrl&quot;: &quot;YOUR_DIRECT_CONNECT_URL&quot;,
    &quot;showTyping&quot;: true,
    &quot;headerBackgroundColor&quot;: &quot;white&quot;,
    &quot;agentTitle&quot;: &quot;Copilot Studio Agent&quot;
}"
```

**Configuration Options:**

| Property | Required | Description | Default |
|----------|----------|-------------|---------|
| `appClientId` | Yes | Your Azure AD app registration client ID | - |
| `tenantId` | Yes | Your Azure AD tenant ID | - |
| `environmentId` | Conditional | Copilot Studio environment ID (required if not using directConnectUrl) | - |
| `agentIdentifier` | Conditional | Your agent's identifier (required if not using directConnectUrl) | - |
| `directConnectUrl` | Conditional | Direct connection URL (use this OR environmentId + agentIdentifier) | - |
| `showTyping` | No | Show typing indicators | `true` |
| `headerBackgroundColor` | No | Header bar color (accepts any CSS color value) | `white` |
| `agentTitle` | No | Display title for the agent | `"Copilot Studio Agent"` |

> [!NOTE]
> You must provide either `directConnectUrl` OR both `environmentId` and `agentIdentifier`.

### Step 5: Test Locally (Optional)

Before building and deploying, you can test the extension locally:

```bash
# Install dependencies
npm install

# Check if gulp is installed, if not, install it
which gulp || npm install -g gulp-cli
# On Windows, use: where gulp || npm install -g gulp-cli

# Serve the solution locally
gulp serve --nobrowser
```

After running `gulp serve`, navigate to the following URL (replace the values with your configuration):

```
https://YOUR-TENANT.sharepoint.com/sites/YOUR-SITE/SitePages/Home.aspx?debugManifestsFile=https://localhost:4321/temp/build/manifests.js&loadSPFX=true&customActions={%224c6e29f2-7eee-4f9f-bbd2-20c8859d0ba2%22:{%22location%22:%22ClientSideExtension.ApplicationCustomizer%22,%22properties%22:{%22appClientId%22:%22YOUR_APP_CLIENT_ID%22,%22tenantId%22:%22YOUR_TENANT_ID%22,%22directConnectUrl%22:%22YOUR_DIRECT_CONNECT_URL%22,%22showTyping%22:true,%22headerBackgroundColor%22:%22white%22,%22agentTitle%22:%22Your%20Agent%20Title%22}}}
```

- Replace `YOUR-TENANT`, `YOUR-SITE`, `YOUR_APP_CLIENT_ID`, `YOUR_TENANT_ID`, and `YOUR_DIRECT_CONNECT_URL` with your actual values
- Ensure you've added `https://localhost:4321` to your app registration's redirect URIs if testing locally

### Step 6: Build and Package

Once you've tested locally (or if you're ready to deploy directly):

```bash
# Build the solution
gulp build

# Bundle the solution
gulp bundle --ship

# Package the solution
gulp package-solution --ship
```

This will create a `.sppkg` file in the `sharepoint/solution` folder.

### Step 7: Deploy to SharePoint

Upload the `.sppkg` file from `sharepoint/solution` to your SharePoint App Catalog. For detailed instructions on creating an app catalog, deploying apps, and adding them to sites, see [Add custom apps to SharePoint](https://learn.microsoft.com/en-us/sharepoint/use-app-catalog#add-custom-apps).

## Troubleshooting

### "Unable to acquire token" error

If you encounter this error:
1. Open your browser's Developer Tools (F12)
2. Go to the **Network** tab
3. Look for failed authentication requests (usually to `login.microsoftonline.com`)
4. Click on the failed requests to see detailed error messages
5. Follow the authentication URLs that MSAL is attempting - the actual error details are often revealed in the response or redirect parameters

Common causes:
- Missing or incorrect redirect URIs in your app registration (check for trailing slashes!)
- Incorrect permissions in the app registration (ensure `CopilotStudio.Copilots.Invoke` is granted)
- Incorrect tenant ID or client ID
- MSAL authentication flow being blocked by browser settings

### "The redirect URI specified in the request does not match the redirect URIs configured for the application" error

Check that the current SharePoint URL has been added as an allowed redirect URI for the provided app registration.

## Additional Resources

- [Built-in SharePoint Channel for Copilot Studio](https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication-add-bot-to-sharepoint#configure-the-sharepoint-channel)
- [Authenticate with Microsoft in Copilot Studio](https://learn.microsoft.com/en-us/microsoft-copilot-studio/configuration-end-user-authentication#authenticate-with-microsoft)
- [Tenant Graph Grounding in Copilot Studio](https://learn.microsoft.com/en-us/microsoft-copilot-studio/knowledge-copilot-studio#tenant-graph-grounding)
- [Microsoft 365 Agents SDK for NodeJS/TypeScript](https://github.com/microsoft/Agents-for-js)
- [BotFramework-WebChat with Fluent UI Theme](https://github.com/microsoft/BotFramework-WebChat#experimental-fluent-ui-theme-pack)
- [Copilot Studio Documentation](https://learn.microsoft.com/en-us/microsoft-copilot-studio/)
- [SharePoint Framework Documentation](https://docs.microsoft.com/en-us/sharepoint/dev/spfx/sharepoint-framework-overview)

## License

This project is licensed under the MIT License - see the LICENSE file for details.
=======
