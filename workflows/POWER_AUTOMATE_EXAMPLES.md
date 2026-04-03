# Power Automate Workflow Examples

## Overview
This directory contains example Power Automate flows for integrating with the Enterprise AI Platform.

## Prerequisites
- Power Automate Premium or Per-User license
- Microsoft 365 account with appropriate permissions
- Access to the Azure Function API endpoints

## Workflow Examples

### 1. Document Approval Workflow
**Flow Name:** `AI-Assisted Document Approval`

**Trigger:** When a file is created or modified in a SharePoint library

**Actions:**
1. Get file properties
2. Call Azure Function to analyze document
3. If document requires approval:
   - Start approval process
   - Send Teams notification to approvers
   - Update document metadata
4. Log result to analytics

**JSON Definition:**
```json
{
  "definition": {
    "$schema": "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
    "actions": {
      "Get_file_properties": {
        "type": "OpenApiConnection",
        "inputs": {
          "host": {
            "connectionName": "shared_sharepointonline",
            "operationId": "GetFileProperties",
            "apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline"
          },
          "parameters": {
            "dataset": "@triggerOutputs()?['body/SiteUrl']",
            "table": "@triggerOutputs()?['body/ListId']",
            "id": "@triggerOutputs()?['body/ID']"
          }
        }
      },
      "Analyze_Document": {
        "type": "Http",
        "inputs": {
          "method": "POST",
          "uri": "https://your-function-app.azurewebsites.net/api/workflows/webhook",
          "headers": {
            "Content-Type": "application/json",
            "X-Webhook-Signature": "@{body('Generate_Signature')}"
          },
          "body": {
            "eventType": "document.approval.requested",
            "data": {
              "documentId": "@outputs('Get_file_properties')?['body/ID']",
              "fileName": "@outputs('Get_file_properties')?['body/{Filename}']",
              "fileUrl": "@outputs('Get_file_properties')?['body/{Link}']",
              "requestedBy": "@triggerOutputs()?['body/Author/Email']"
            }
          }
        },
        "runAfter": {
          "Get_file_properties": ["Succeeded"]
        }
      },
      "Condition_Requires_Approval": {
        "type": "If",
        "expression": {
          "and": [
            {
              "equals": [
                "@outputs('Analyze_Document')?['body/processed']",
                true
              ]
            }
          ]
        },
        "actions": {
          "Start_approval": {
            "type": "OpenApiConnectionWebhook",
            "inputs": {
              "host": {
                "connectionName": "shared_approvals",
                "operationId": "CreateApproval",
                "apiId": "/providers/Microsoft.PowerApps/apis/shared_approvals"
              },
              "parameters": {
                "approvalType": "Basic",
                "title": "Approve: @{outputs('Get_file_properties')?['body/{Filename}']}",
                "assignedTo": "@outputs('Analyze_Document')?['body/details/approvers']",
                "details": "Please review and approve this document."
              }
            }
          },
          "Post_to_Teams": {
            "type": "OpenApiConnection",
            "inputs": {
              "host": {
                "connectionName": "shared_teams",
                "operationId": "PostMessageToChannel",
                "apiId": "/providers/Microsoft.PowerApps/apis/shared_teams"
              },
              "parameters": {
                "groupId": "team-id",
                "channelId": "channel-id",
                "message": {
                  "content": "New document pending approval: @{outputs('Get_file_properties')?['body/{Filename}']}"
                }
              }
            },
            "runAfter": {
              "Start_approval": ["Succeeded"]
            }
          },
          "Update_file_properties": {
            "type": "OpenApiConnection",
            "inputs": {
              "host": {
                "connectionName": "shared_sharepointonline",
                "operationId": "PatchFileItem",
                "apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline"
              },
              "parameters": {
                "dataset": "@triggerOutputs()?['body/SiteUrl']",
                "table": "@triggerOutputs()?['body/ListId']",
                "id": "@triggerOutputs()?['body/ID']",
                "item": {
                  "ApprovalStatus": "Pending",
                  "ApproversAssigned": "@join(outputs('Analyze_Document')?['body/details/approvers'], ';')"
                }
              }
            },
            "runAfter": {
              "Post_to_Teams": ["Succeeded"]
            }
          }
        },
        "runAfter": {
          "Analyze_Document": ["Succeeded"]
        }
      }
    },
    "triggers": {
      "When_a_file_is_created_or_modified": {
        "type": "OpenApiConnection",
        "inputs": {
          "host": {
            "connectionName": "shared_sharepointonline",
            "operationId": "OnNewOrModifiedFile",
            "apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline"
          },
          "parameters": {
            "dataset": "https://yourtenant.sharepoint.com/sites/yoursite",
            "table": "shared-documents"
          }
        },
        "recurrence": {
          "frequency": "Minute",
          "interval": 5
        }
      }
    }
  }
}
```

---

### 2. AI Chat Alert Notifications
**Flow Name:** `Send Teams Alert from AI Chat`

**Trigger:** When a high-priority issue is detected in chat

**Actions:**
1. Receive webhook from Azure Function
2. Parse issue details
3. Create Planner task
4. Send adaptive card to Teams
5. Log to SharePoint list

**Simplified Flow Steps:**
```
1. HTTP Webhook Trigger
   ├─ Initialize variables
   ├─ Parse JSON from webhook
   └─ Branch based on priority

2. If High Priority:
   ├─ Create Planner Task
   │  ├─ Bucket: "Urgent"
   │  ├─ Due Date: +1 day
   │  └─ Assign to: Support Team
   │
   ├─ Post Adaptive Card to Teams
   │  ├─ Channel: #alerts
   │  └─ Include action buttons
   │
   └─ Add item to SharePoint
      └─ List: "Issue Tracker"

3. Else:
   └─ Send email notification
```

---

### 3. Scheduled Data Sync
**Flow Name:** `Sync Employee Data to AI Platform`

**Trigger:** Recurrence (Daily at 3:00 AM)

**Actions:**
1. Get users from Azure AD
2. For each user:
   - Call Azure Function API
   - Create or update user record
   - Log sync result
3. Send summary email

**Power Automate Expression Examples:**
```javascript
// Format date for API
formatDateTime(utcNow(), 'yyyy-MM-ddTHH:mm:ssZ')

// Extract user email domain
split(items('Apply_to_each')?['mail'], '@')[1]

// Build API URL
concat('https://your-function-app.azurewebsites.net/api/users/', items('Apply_to_each')?['id'])

// Generate HMAC signature
base64(
  hmacsha256(
    body('Compose_Payload'),
    variables('WebhookSecret')
  )
)
```

---

### 4. Q&A Bot Integration
**Flow Name:** `Process Q&A from Teams`

**Trigger:** When a keywords is mentioned in Teams

**Actions:**
1. Get message content
2. Call AI API to generate answer
3. Reply in thread with answer and sources

**Implementation:**
```json
{
  "triggers": {
    "When_keywords_are_mentioned": {
      "type": "OpenApiConnectionWebhook",
      "inputs": {
        "host": {
          "connectionName": "shared_teams",
          "operationId": "OnKeywordMention",
          "apiId": "/providers/Microsoft.PowerApps/apis/shared_teams"
        },
        "parameters": {
          "keywords": "@bot, help, question"
        }
      }
    }
  },
  "actions": {
    "Get_message_details": {
      "type": "OpenApiConnection",
      "inputs": {
        "host": {
          "connectionName": "shared_teams",
          "operationId": "GetMessage"
        },
        "parameters": {
          "messageId": "@triggerBody()?['messageId']"
        }
      }
    },
    "Call_AI_API": {
      "type": "Http",
      "inputs": {
        "method": "POST",
        "uri": "https://your-function-app.azurewebsites.net/api/chat",
        "headers": {
          "Authorization": "Bearer @{body('Get_Access_Token')?['access_token']}",
          "Content-Type": "application/json"
        },
        "body": {
          "message": "@outputs('Get_message_details')?['body/body/content']",
          "userId": "@outputs('Get_message_details')?['body/from/user/id']"
        }
      },
      "runAfter": {
        "Get_message_details": ["Succeeded"]
      }
    },
    "Reply_to_message": {
      "type": "OpenApiConnection",
      "inputs": {
        "host": {
          "connectionName": "shared_teams",
          "operationId": "ReplyToMessage"
        },
        "parameters": {
          "messageId": "@triggerBody()?['messageId']",
          "replyToId": "@triggerBody()?['messageId']",
          "message": {
            "content": "@outputs('Call_AI_API')?['body/message']"
          }
        }
      },
      "runAfter": {
        "Call_AI_API": ["Succeeded"]
      }
    }
  }
}
```

---

### 5. Automated Report Generation
**Flow Name:** `Weekly AI Usage Report`

**Trigger:** Recurrence (Weekly on Monday morning)

**Actions:**
1. Call analytics API for past week
2. Generate Excel report
3. Save to SharePoint
4. Email to stakeholders

---

## Custom Connectors

### Azure Function Custom Connector

**OpenAPI Definition:**
```yaml
openapi: 3.0.0
info:
  title: Enterprise AI Platform API
  version: 1.0.0
  description: Custom connector for Enterprise AI Platform
servers:
  - url: https://your-function-app.azurewebsites.net
paths:
  /api/chat:
    post:
      summary: Send chat message
      operationId: SendChatMessage
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                message:
                  type: string
                conversationId:
                  type: string
                userId:
                  type: string
      responses:
        '200':
          description: Success
          content:
            application/json:
              schema:
                type: object
                properties:
                  message:
                    type: string
                  conversationId:
                    type: string
      security:
        - BearerAuth: []

  /api/analytics:
    get:
      summary: Get analytics data
      operationId: GetAnalytics
      parameters:
        - name: timeRange
          in: query
          schema:
            type: string
            enum: [7d, 30d, 90d]
        - name: scope
          in: query
          schema:
            type: string
            enum: [user, organization]
      responses:
        '200':
          description: Success
      security:
        - BearerAuth: []

  /api/workflows/trigger:
    post:
      summary: Trigger workflow
      operationId: TriggerWorkflow
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                flowId:
                  type: string
                data:
                  type: object
      responses:
        '200':
          description: Success
      security:
        - BearerAuth: []

components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
```

---

## Security Configuration

### Authentication Setup

1. **Register App in Azure AD**
   - Go to Azure Portal > Azure Active Directory > App registrations
   - New registration: "PowerAutomate-Connector"
   - Copy Client ID and create Client Secret

2. **Configure Power Automate Connection**
   - In Power Automate, go to Data > Custom Connectors
   - Create new custom connector from OpenAPI definition
   - Set authentication type: OAuth 2.0
   - Configure OAuth settings:
     - Identity Provider: Azure Active Directory
     - Client ID: [from step 1]
     - Client Secret: [from step 1]
     - Resource URL: https://your-function-app.azurewebsites.net

3. **Test Connection**
   - Create test flow
   - Add custom connector action
   - Sign in and authorize

---

## Best Practices

### Error Handling
```
Try-Catch Pattern:
├─ Scope: Try
│  └─ Main workflow actions
├─ Scope: Catch
│  ├─ Condition: Check error type
│  ├─ Send error notification
│  ├─ Log to SharePoint
│  └─ Mark workflow as failed
└─ Configure run after: has failed
```

### Rate Limiting
- Use delay actions between API calls
- Implement retry policies with exponential backoff
- Monitor API usage in Azure Application Insights

### Monitoring
- Enable flow analytics
- Set up alerts for failures
- Use Application Insights for API monitoring
- Create Power BI dashboard for workflow metrics

---

## Deployment

### Export Flow
1. Go to Power Automate > My flows
2. Select flow > Export > Package (.zip)
3. Include connections and dependencies

### Import Flow
1. Go to Power Automate > My flows > Import
2. Upload package
3. Configure connections
4. Update environment-specific values
5. Turn on flow

### Environment Variables
Create environment variables for:
- API endpoints
- Team IDs
- SharePoint site URLs
- Email recipients

---

## Testing

### Manual Testing
1. Save flow
2. Click "Test" button
3. Select "Manually" or "With a previous run"
4. Trigger the flow
5. Review run history

### Automated Testing
- Use HTTP action to call flows via webhook
- Create test harness in Azure Function
- Validate outputs match expectations

---

## Common Patterns

### Pagination
```javascript
do {
  // Get batch of items with skip token
  var response = HTTP.Get(url + "?$skipToken=" + skipToken);
  
  // Process items
  items.addAll(response.items);
  
  // Update skip token
  skipToken = response.nextLink;
  
} while (skipToken != null);
```

### Parallel Processing
```
Apply to each:
│  Settings > Concurrency Control
│  ├─ Turn on: Yes
│  └─ Degree of Parallelism: 10
```

### Conditional Retry
```
Do until loop:
│  Condition: @equals(variables('success'), true)
│  Limit:
│  ├─ Count: 3
│  └─ Timeout: PT5M
│  
│  Actions:
│  ├─ Try API call
│  ├─ If success: Set variable success = true
│  └─ If fail: Delay 30 seconds
```

---

## Resources

- [Power Automate Documentation](https://learn.microsoft.com/en-us/power-automate/)
- [Custom Connectors Guide](https://learn.microsoft.com/en-us/connectors/custom-connectors/)
- [Azure Functions Integration](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-http-webhook-trigger)
