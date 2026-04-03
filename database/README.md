# Database Schema Documentation

## Overview
This database schema supports the Enterprise AI-Enabled Platform with a focus on user management, configuration, audit logging, and usage analytics.

## Tables

### Users
Stores user profile information synchronized from Azure AD.

**Key Fields:**
- `UserId`: Unique identifier (GUID)
- `AzureADObjectId`: Azure AD Object ID for SSO
- `Email`: User's email address
- `DisplayName`: User's display name
- `IsActive`: Active status flag

**Indexes:**
- Email (for quick lookups)
- AzureADObjectId (for SSO validation)

### UserRoles
Maps users to their assigned roles for RBAC.

**Common Roles:**
- `admin`: Full system access
- `user`: Standard user access
- `viewer`: Read-only access

### Configuration
Stores system-wide configuration settings.

**Key Features:**
- Support for encrypted values
- Audit trail (UpdatedBy, UpdatedAt)
- Centralized config management

### AgentConfigurations
Stores Copilot Studio agent configurations.

**Purpose:**
- Support multiple agents
- Environment-specific settings
- Easy agent deployment

### AuditLog
Comprehensive audit trail for compliance.

**Tracked Events:**
- User actions
- Configuration changes
- Access to sensitive data
- Failed authentication attempts

**Indexes:**
- UserId + Timestamp (user activity)
- EntityType (entity-based queries)
- Timestamp (time-based queries)

### ErrorLogs
Centralized error logging.

**Severity Levels:**
- Critical
- Error
- Warning
- Info

### UsageStatistics
Daily summary of user activity.

**Metrics:**
- Total interactions
- Tokens consumed
- Average response time
- Error count

**Purpose:**
- Cost tracking
- Performance monitoring
- Usage reporting

### DocumentReferences
Tracks indexed documents from SharePoint/OneDrive.

**Fields:**
- DriveId, ItemId: Microsoft Graph identifiers
- LastIndexed: When document was last processed
- AccessCount: Popularity metric

## Stored Procedures

### sp_GetOrCreateUser
Creates or updates user record on login.

**Usage:**
```sql
EXEC sp_GetOrCreateUser 
    @AzureADObjectId = 'aad-object-id',
    @Email = 'user@company.com',
    @DisplayName = 'John Doe';
```

### sp_LogAuditEvent
Logs an audit event.

**Usage:**
```sql
EXEC sp_LogAuditEvent
    @UserId = 'user-guid',
    @Action = 'AccessDocument',
    @EntityType = 'Document',
    @EntityId = 'document-id';
```

### sp_UpdateUsageStatistics
Updates daily usage statistics.

**Usage:**
```sql
EXEC sp_UpdateUsageStatistics
    @UserId = 'user-guid',
    @Date = '2026-04-03',
    @Interactions = 1,
    @TokensUsed = 1500,
    @ResponseTime = 2340;
```

## Security Features

### Row-Level Security (RLS)
Commented out in schema but can be enabled for multi-tenant scenarios.

### Auditing
All critical operations are logged to the AuditLog table.

### Encryption
- Sensitive configuration values can be marked as encrypted
- Application layer handles encryption/decryption
- Keys stored in Azure Key Vault

## Maintenance

### Indexing Strategy
- Clustered indexes on primary keys
- Non-clustered indexes on frequently queried columns
- Regular index maintenance recommended

### Data Retention
- AuditLog: 90 days (configurable)
- ErrorLogs: 30 days (configurable)
- UsageStatistics: 2 years (for trend analysis)

### Backup Strategy
- Daily automated backups (Azure SQL)
- 35-day retention period
- Point-in-time restore capability

## Performance Considerations

### Partitioning
For high-volume deployments, consider partitioning:
- AuditLog by Timestamp (monthly partitions)
- UsageStatistics by Date (monthly partitions)

### Archival
Move old data to cold storage:
```sql
-- Example: Archive old audit logs
SELECT * INTO dbo.AuditLog_Archive_2025
FROM dbo.AuditLog
WHERE Timestamp < '2025-01-01';

DELETE FROM dbo.AuditLog
WHERE Timestamp < '2025-01-01';
```

## Cosmos DB Collections

The platform also uses Azure Cosmos DB for:

### Conversations Container
Stores chat conversation history.

**Document Structure:**
```json
{
  "id": "message-guid",
  "conversationId": "conversation-guid",
  "userId": "user-guid",
  "role": "user" | "assistant",
  "content": "message text",
  "timestamp": "2026-04-03T10:30:00Z",
  "partitionKey": "user-guid"
}
```

**Partition Key:** userId

### Analytics Container
Stores real-time analytics events.

**Document Structure:**
```json
{
  "id": "event-guid",
  "userId": "user-guid",
  "eventType": "chat" | "search" | "document_access",
  "eventData": { ... },
  "timestamp": "2026-04-03T10:30:00Z",
  "partitionKey": "user-guid"
}
```

**Partition Key:** userId

**TTL:** 90 days (auto-delete old events)

## Migration Strategy

### Initial Setup
1. Run `schema.sql` on new Azure SQL Database
2. Create Cosmos DB database and containers
3. Configure connection strings in Key Vault
4. Run sample data scripts for testing

### Updates
- Use migration scripts with version numbers
- Test in development environment first
- Apply during maintenance window

### Rollback
- Keep backup before migration
- Have rollback scripts ready
- Test rollback procedure
