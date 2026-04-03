# Infrastructure Deployment Guide

## Overview
This directory contains Bicep templates for deploying the Enterprise AI Platform infrastructure to Azure.

## Prerequisites

1. **Azure CLI** (version 2.50.0 or later)
   ```bash
   az --version
   az upgrade
   ```

2. **Azure Account** with appropriate permissions:
   - Contributor role on subscription or resource group
   - User Access Administrator (for RBAC assignments)

3. **Azure Subscription** with:
   - Azure OpenAI access (requires application approval)
   - Sufficient quota for resources

## Resource Topology

```
Resource Group
├── Storage Account (documents, files)
├── Application Insights (monitoring)
├── Key Vault (secrets, keys, certificates)
├── App Service Plan (Linux, PremiumV3 in prod)
├── Function App (Node.js 20 runtime)
│   └── Staging Slot (production only)
├── Cosmos DB Account (serverless)
│   └── Database: EnterpriseAI
│       ├── Container: Conversations
│       └── Container: Analytics
└── SQL Server
    └── Database: EnterpriseAI
```

## Deployment Steps

### 1. Login to Azure
```bash
az login
az account set --subscription "Your Subscription Name"
```

### 2. Create Resource Group
```bash
# Development
az group create \
  --name rg-enterprise-ai-platform-dev \
  --location eastus

# Production
az group create \
  --name rg-enterprise-ai-platform-prod \
  --location eastus
```

### 3. Validate Template
```bash
# Development
az deployment group validate \
  --resource-group rg-enterprise-ai-platform-dev \
  --template-file main.bicep \
  --parameters parameters.dev.json

# Production
az deployment group validate \
  --resource-group rg-enterprise-ai-platform-prod \
  --template-file main.bicep \
  --parameters parameters.prod.json
```

### 4. Deploy Infrastructure
```bash
# Development
az deployment group create \
  --resource-group rg-enterprise-ai-platform-dev \
  --template-file main.bicep \
  --parameters parameters.dev.json \
  --name dev-deployment-$(date +%Y%m%d-%H%M%S)

# Production
az deployment group create \
  --resource-group rg-enterprise-ai-platform-prod \
  --template-file main.bicep \
  --parameters parameters.prod.json \
  --name prod-deployment-$(date +%Y%m%d-%H%M%S)
```

### 5. Capture Outputs
```bash
az deployment group show \
  --resource-group rg-enterprise-ai-platform-dev \
  --name dev-deployment-TIMESTAMP \
  --query properties.outputs
```

## Post-Deployment Configuration

### 1. Configure Key Vault Secrets

```bash
# Get Key Vault name from deployment outputs
KV_NAME=$(az deployment group show \
  --resource-group rg-enterprise-ai-platform-dev \
  --name dev-deployment-TIMESTAMP \
  --query properties.outputs.keyVaultName.value -o tsv)

# Add secrets
az keyvault secret set --vault-name $KV_NAME --name "AZURE-CLIENT-SECRET" --value "your-client-secret"
az keyvault secret set --vault-name $KV_NAME --name "AZURE-OPENAI-API-KEY" --value "your-openai-key"
az keyvault secret set --vault-name $KV_NAME --name "WEBHOOK-SECRET" --value "your-webhook-secret"
```

### 2. Configure SQL Database

```bash
# Get SQL Server name
SQL_SERVER=$(az deployment group show \
  --resource-group rg-enterprise-ai-platform-dev \
  --name dev-deployment-TIMESTAMP \
  --query properties.outputs.sqlServerName.value -o tsv)

# Run schema script
sqlcmd -S $SQL_SERVER -U sqladmin -P 'YourPassword' -d EnterpriseAI -i ../database/sql/schema.sql
```

### 3. Configure Function App Settings

```bash
# Get Function App name
FUNCTION_APP=$(az deployment group show \
  --resource-group rg-enterprise-ai-platform-dev \
  --name dev-deployment-TIMESTAMP \
  --query properties.outputs.functionAppName.value -o tsv)

# Add additional app settings
az functionapp config appsettings set \
  --resource-group rg-enterprise-ai-platform-dev \
  --name $FUNCTION_APP \
  --settings \
    "AZURE_OPENAI_ENDPOINT=https://your-openai.openai.azure.com/" \
    "AZURE_OPENAI_DEPLOYMENT_NAME=gpt-4" \
    "AZURE_TENANT_ID=$(az account show --query tenantId -o tsv)"
```

## Cost Estimation

### Development Environment
| Resource | SKU | Estimated Monthly Cost |
|----------|-----|------------------------|
| Function App (Basic B1) | 1 instance | $13 |
| SQL Database (Basic) | 2GB | $5 |
| Cosmos DB (Serverless) | Low usage | $1-5 |
| Storage Account (LRS) | 10GB | $0.20 |
| Application Insights | 5GB | $12 |
| Key Vault | Standard | $0.03 |
| **Total** | | **~$31-35/month** |

### Production Environment
| Resource | SKU | Estimated Monthly Cost |
|----------|-----|------------------------|
| Function App (P1v3) | 2 instances | $350 |
| SQL Database (S3) | 100 DTU | $270 |
| Cosmos DB (Serverless) | Moderate usage | $50-100 |
| Storage Account (GRS) | 100GB | $5 |
| Application Insights | 50GB | $115 |
| Key Vault | Standard | $0.50 |
| **Total** | | **~$790-840/month** |

*Note: Costs do not include Azure OpenAI usage, which varies by token consumption.*

## Scaling Configuration

### Auto-Scaling (Production)

```bash
# Configure Function App auto-scale
az monitor autoscale create \
  --resource-group rg-enterprise-ai-platform-prod \
  --resource $FUNCTION_APP \
  --resource-type Microsoft.Web/sites \
  --name autoscale-rules \
  --min-count 2 \
  --max-count 10 \
  --count 2

# Add scale-out rule (CPU > 75%)
az monitor autoscale rule create \
  --resource-group rg-enterprise-ai-platform-prod \
  --autoscale-name autoscale-rules \
  --condition "Percentage CPU > 75 avg 5m" \
  --scale out 1

# Add scale-in rule (CPU < 25%)
az monitor autoscale rule create \
  --resource-group rg-enterprise-ai-platform-prod \
  --autoscale-name autoscale-rules \
  --condition "Percentage CPU < 25 avg 10m" \
  --scale in 1
```

## Monitoring & Alerts

### Create Alerts

```bash
# Function execution failures
az monitor metrics alert create \
  --name "High Function Errors" \
  --resource-group rg-enterprise-ai-platform-prod \
  --scopes $FUNCTION_APP \
  --condition "count FunctionExecutionFailures > 10" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action email notify-devops@company.com

# Database DTU threshold
az monitor metrics alert create \
  --name "High Database DTU" \
  --resource-group rg-enterprise-ai-platform-prod \
  --scopes "/subscriptions/{sub-id}/resourceGroups/rg-enterprise-ai-platform-prod/providers/Microsoft.Sql/servers/{server}/databases/EnterpriseAI" \
  --condition "avg dtu_consumption_percent > 80" \
  --window-size 5m
```

## Disaster Recovery

### Backup Strategy

1. **SQL Database**: Automatic backups (35-day retention)
2. **Cosmos DB**: Continuous backup (7-day recovery window)
3. **Storage Account**: GRS replication in production
4. **Key Vault**: Soft delete enabled (90-day retention)

### Restore Procedures

#### SQL Database Point-in-Time Restore
```bash
az sql db restore \
  --resource-group rg-enterprise-ai-platform-prod \
  --server $SQL_SERVER \
  --name EnterpriseAI \
  --dest-name EnterpriseAI-Restored \
  --time "2026-04-03T10:00:00Z"
```

#### Cosmos DB Restore
```bash
az cosmosdb sql database restore \
  --account-name $COSMOS_ACCOUNT \
  --resource-group rg-enterprise-ai-platform-prod \
  --name EnterpriseAI \
  --restore-timestamp "2026-04-03T10:00:00Z"
```

## Security Hardening

### Network Isolation (Production)

```bash
# Create Virtual Network
az network vnet create \
  --resource-group rg-enterprise-ai-platform-prod \
  --name vnet-enterprise-ai \
  --address-prefix 10.0.0.0/16 \
  --subnet-name subnet-functions \
  --subnet-prefix 10.0.1.0/24

# Enable VNET integration for Function App
az functionapp vnet-integration add \
  --resource-group rg-enterprise-ai-platform-prod \
  --name $FUNCTION_APP \
  --vnet vnet-enterprise-ai \
  --subnet subnet-functions

# Restrict Key Vault access to VNET
az keyvault update \
  --resource-group rg-enterprise-ai-platform-prod \
  --name $KV_NAME \
  --default-action Deny
```

### Enable Private Endpoints

```bash
# SQL Database private endpoint
az network private-endpoint create \
  --resource-group rg-enterprise-ai-platform-prod \
  --name pe-sql \
  --vnet-name vnet-enterprise-ai \
  --subnet subnet-functions \
  --private-connection-resource-id "/subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.Sql/servers/$SQL_SERVER" \
  --group-id sqlServer \
  --connection-name sql-connection
```

## Cleanup

```bash
# Delete resource group (removes all resources)
az group delete \
  --name rg-enterprise-ai-platform-dev \
  --yes \
  --no-wait
```

## Troubleshooting

### Common Issues

1. **Deployment Timeout**
   - Increase timeout: `--timeout 30m`
   - Deploy resources sequentially

2. **RBAC Assignment Fails**
   - Ensure service principal has propagated (wait 60s)
   - Verify User Access Administrator role

3. **Cosmos DB Quota Exceeded**
   - Request quota increase via Azure Portal
   - Use different region

4. **SQL Firewall Blocks Connection**
   - Add your IP: `az sql server firewall-rule create`
   - Enable "Allow Azure services"

## Additional Resources

- [Bicep Documentation](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/)
- [Azure Functions Best Practices](https://learn.microsoft.com/en-us/azure/azure-functions/functions-best-practices)
- [Cosmos DB Optimization](https://learn.microsoft.com/en-us/azure/cosmos-db/optimize-cost)
