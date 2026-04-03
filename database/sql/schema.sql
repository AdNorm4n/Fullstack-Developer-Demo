-- ============================================
-- Enterprise AI Platform Database Schema
-- Azure SQL Database
-- ============================================

-- Enable Row-Level Security
ALTER DATABASE CURRENT SET COMPATIBILITY_LEVEL = 150;
GO

-- ============================================
-- Users Table
-- ============================================
CREATE TABLE [dbo].[Users] (
    [UserId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [AzureADObjectId] NVARCHAR(100) NOT NULL UNIQUE,
    [Email] NVARCHAR(255) NOT NULL,
    [DisplayName] NVARCHAR(255) NOT NULL,
    [Department] NVARCHAR(100),
    [JobTitle] NVARCHAR(100),
    [IsActive] BIT NOT NULL DEFAULT 1,
    [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    [UpdatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    [LastLoginAt] DATETIME2,
    INDEX [IX_Users_Email] ([Email]),
    INDEX [IX_Users_AzureADObjectId] ([AzureADObjectId])
);
GO

-- ============================================
-- User Roles Table
-- ============================================
CREATE TABLE [dbo].[UserRoles] (
    [UserRoleId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [UserId] UNIQUEIDENTIFIER NOT NULL,
    [RoleName] NVARCHAR(50) NOT NULL,
    [AssignedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    [AssignedBy] UNIQUEIDENTIFIER,
    FOREIGN KEY ([UserId]) REFERENCES [dbo].[Users]([UserId]) ON DELETE CASCADE,
    FOREIGN KEY ([AssignedBy]) REFERENCES [dbo].[Users]([UserId]),
    INDEX [IX_UserRoles_UserId] ([UserId])
);
GO

-- ============================================
-- Configuration Table
-- ============================================
CREATE TABLE [dbo].[Configuration] (
    [ConfigId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [ConfigKey] NVARCHAR(100) NOT NULL UNIQUE,
    [ConfigValue] NVARCHAR(MAX) NOT NULL,
    [Description] NVARCHAR(500),
    [IsEncrypted] BIT NOT NULL DEFAULT 0,
    [UpdatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    [UpdatedBy] UNIQUEIDENTIFIER,
    FOREIGN KEY ([UpdatedBy]) REFERENCES [dbo].[Users]([UserId]),
    INDEX [IX_Configuration_ConfigKey] ([ConfigKey])
);
GO

-- ============================================
-- Agent Configurations Table
-- ============================================
CREATE TABLE [dbo].[AgentConfigurations] (
    [AgentConfigId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [AgentName] NVARCHAR(100) NOT NULL,
    [AgentIdentifier] NVARCHAR(200) NOT NULL,
    [EnvironmentId] NVARCHAR(200) NOT NULL,
    [DirectConnectUrl] NVARCHAR(500),
    [IsActive] BIT NOT NULL DEFAULT 1,
    [CreatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    [UpdatedAt] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    [CreatedBy] UNIQUEIDENTIFIER,
    FOREIGN KEY ([CreatedBy]) REFERENCES [dbo].[Users]([UserId]),
    INDEX [IX_AgentConfigurations_AgentName] ([AgentName])
);
GO

-- ============================================
-- Audit Log Table
-- ============================================
CREATE TABLE [dbo].[AuditLog] (
    [AuditId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [UserId] UNIQUEIDENTIFIER,
    [Action] NVARCHAR(100) NOT NULL,
    [EntityType] NVARCHAR(50),
    [EntityId] NVARCHAR(100),
    [OldValue] NVARCHAR(MAX),
    [NewValue] NVARCHAR(MAX),
    [IPAddress] NVARCHAR(50),
    [UserAgent] NVARCHAR(500),
    [Timestamp] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    FOREIGN KEY ([UserId]) REFERENCES [dbo].[Users]([UserId]),
    INDEX [IX_AuditLog_UserId_Timestamp] ([UserId], [Timestamp]),
    INDEX [IX_AuditLog_EntityType] ([EntityType]),
    INDEX [IX_AuditLog_Timestamp] ([Timestamp])
);
GO

-- ============================================
-- Error Logs Table
-- ============================================
CREATE TABLE [dbo].[ErrorLogs] (
    [ErrorId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [UserId] UNIQUEIDENTIFIER,
    [ErrorMessage] NVARCHAR(MAX) NOT NULL,
    [StackTrace] NVARCHAR(MAX),
    [ErrorCode] NVARCHAR(50),
    [Severity] NVARCHAR(20) NOT NULL,
    [Source] NVARCHAR(100),
    [Timestamp] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    FOREIGN KEY ([UserId]) REFERENCES [dbo].[Users]([UserId]),
    INDEX [IX_ErrorLogs_Timestamp] ([Timestamp]),
    INDEX [IX_ErrorLogs_Severity] ([Severity])
);
GO

-- ============================================
-- Usage Statistics Table (Summary)
-- ============================================
CREATE TABLE [dbo].[UsageStatistics] (
    [StatId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [UserId] UNIQUEIDENTIFIER NOT NULL,
    [Date] DATE NOT NULL,
    [TotalInteractions] INT NOT NULL DEFAULT 0,
    [TotalTokensUsed] INT NOT NULL DEFAULT 0,
    [AverageResponseTime] INT, -- milliseconds
    [ErrorCount] INT NOT NULL DEFAULT 0,
    [LastUpdated] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    FOREIGN KEY ([UserId]) REFERENCES [dbo].[Users]([UserId]) ON DELETE CASCADE,
    INDEX [IX_UsageStatistics_UserId_Date] ([UserId], [Date]),
    INDEX [IX_UsageStatistics_Date] ([Date])
);
GO

-- ============================================
-- Document References Table
-- ============================================
CREATE TABLE [dbo].[DocumentReferences] (
    [DocumentId] UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    [DriveId] NVARCHAR(200) NOT NULL,
    [ItemId] NVARCHAR(200) NOT NULL,
    [FileName] NVARCHAR(500) NOT NULL,
    [FileType] NVARCHAR(50),
    [WebUrl] NVARCHAR(1000),
    [LastIndexed] DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    [IndexStatus] NVARCHAR(50) NOT NULL DEFAULT 'Pending',
    [AccessCount] INT NOT NULL DEFAULT 0,
    INDEX [IX_DocumentReferences_DriveId_ItemId] ([DriveId], [ItemId]),
    INDEX [IX_DocumentReferences_LastIndexed] ([LastIndexed])
);
GO

-- ============================================
-- Stored Procedures
-- ============================================

-- Get or Create User
CREATE OR ALTER PROCEDURE [dbo].[sp_GetOrCreateUser]
    @AzureADObjectId NVARCHAR(100),
    @Email NVARCHAR(255),
    @DisplayName NVARCHAR(255),
    @Department NVARCHAR(100) = NULL,
    @JobTitle NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Update last login
    UPDATE [dbo].[Users]
    SET [LastLoginAt] = GETUTCDATE(),
        [UpdatedAt] = GETUTCDATE()
    WHERE [AzureADObjectId] = @AzureADObjectId;

    -- Insert if not exists
    IF @@ROWCOUNT = 0
    BEGIN
        INSERT INTO [dbo].[Users] ([AzureADObjectId], [Email], [DisplayName], [Department], [JobTitle])
        VALUES (@AzureADObjectId, @Email, @DisplayName, @Department, @JobTitle);
    END

    -- Return user
    SELECT * FROM [dbo].[Users] WHERE [AzureADObjectId] = @AzureADObjectId;
END
GO

-- Log Audit Event
CREATE OR ALTER PROCEDURE [dbo].[sp_LogAuditEvent]
    @UserId UNIQUEIDENTIFIER,
    @Action NVARCHAR(100),
    @EntityType NVARCHAR(50) = NULL,
    @EntityId NVARCHAR(100) = NULL,
    @OldValue NVARCHAR(MAX) = NULL,
    @NewValue NVARCHAR(MAX) = NULL,
    @IPAddress NVARCHAR(50) = NULL,
    @UserAgent NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO [dbo].[AuditLog] 
        ([UserId], [Action], [EntityType], [EntityId], [OldValue], [NewValue], [IPAddress], [UserAgent])
    VALUES 
        (@UserId, @Action, @EntityType, @EntityId, @OldValue, @NewValue, @IPAddress, @UserAgent);
END
GO

-- Update Usage Statistics
CREATE OR ALTER PROCEDURE [dbo].[sp_UpdateUsageStatistics]
    @UserId UNIQUEIDENTIFIER,
    @Date DATE,
    @Interactions INT = 1,
    @TokensUsed INT = 0,
    @ResponseTime INT = NULL,
    @Errors INT = 0
AS
BEGIN
    SET NOCOUNT ON;

    MERGE [dbo].[UsageStatistics] AS target
    USING (SELECT @UserId AS UserId, @Date AS Date) AS source
    ON (target.UserId = source.UserId AND target.Date = source.Date)
    WHEN MATCHED THEN
        UPDATE SET
            [TotalInteractions] = target.[TotalInteractions] + @Interactions,
            [TotalTokensUsed] = target.[TotalTokensUsed] + @TokensUsed,
            [AverageResponseTime] = 
                CASE 
                    WHEN @ResponseTime IS NOT NULL THEN 
                        (COALESCE(target.[AverageResponseTime], 0) * target.[TotalInteractions] + @ResponseTime) 
                        / (target.[TotalInteractions] + 1)
                    ELSE target.[AverageResponseTime]
                END,
            [ErrorCount] = target.[ErrorCount] + @Errors,
            [LastUpdated] = GETUTCDATE()
    WHEN NOT MATCHED THEN
        INSERT ([UserId], [Date], [TotalInteractions], [TotalTokensUsed], [AverageResponseTime], [ErrorCount])
        VALUES (@UserId, @Date, @Interactions, @TokensUsed, @ResponseTime, @Errors);
END
GO

-- ============================================
-- Sample Data (for testing)
-- ============================================

-- Insert sample configuration
INSERT INTO [dbo].[Configuration] ([ConfigKey], [ConfigValue], [Description])
VALUES 
    ('MaxTokensPerRequest', '4000', 'Maximum tokens allowed per AI request'),
    ('DefaultTemperature', '0.7', 'Default temperature for AI model'),
    ('EnableTelemetry', 'true', 'Enable usage telemetry collection'),
    ('RateLimitPerUser', '100', 'Maximum requests per user per hour');
GO

-- ============================================
-- Row-Level Security (Example)
-- ============================================

-- Create security policy for multi-tenant scenarios
-- CREATE SCHEMA Security;
-- GO

-- CREATE FUNCTION Security.fn_securitypredicate(@UserId AS UNIQUEIDENTIFIER)
-- RETURNS TABLE
-- WITH SCHEMABINDING
-- AS
-- RETURN SELECT 1 AS fn_securitypredicate_result
-- WHERE @UserId = CAST(SESSION_CONTEXT(N'UserId') AS UNIQUEIDENTIFIER);
-- GO

-- CREATE SECURITY POLICY Security.UserFilter
-- ADD FILTER PREDICATE Security.fn_securitypredicate(UserId)
-- ON dbo.UsageStatistics
-- WITH (STATE = ON);
-- GO

PRINT 'Database schema created successfully';
