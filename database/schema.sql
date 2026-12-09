-- =============================================================================
-- ShopZone - Azure SQL Database Schema (T-SQL)
-- Target Platform: Microsoft Azure SQL Database
-- =============================================================================

-- 1. Users Table (Customers & Administrators)
IF OBJECT_ID('dbo.Users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        FullName NVARCHAR(120) NOT NULL,
        Email NVARCHAR(255) NOT NULL UNIQUE,
        PasswordHash NVARCHAR(512) NOT NULL,
        Role NVARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (Role IN ('customer', 'admin')),
        IsActive BIT NOT NULL DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Users_Email ON dbo.Users(Email);
END;
GO

-- 2. Categories Table
IF OBJECT_ID('dbo.Categories', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Categories (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Name NVARCHAR(100) NOT NULL UNIQUE,
        Slug NVARCHAR(120) NOT NULL UNIQUE,
        Description NVARCHAR(500) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;
GO

-- 3. Products Table
IF OBJECT_ID('dbo.Products', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Products (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        CategoryId INT NOT NULL,
        Name NVARCHAR(200) NOT NULL,
        Description NVARCHAR(1000) NULL,
        Price DECIMAL(12, 2) NOT NULL CHECK (Price >= 0),
        Stock INT NOT NULL DEFAULT 25 CHECK (Stock >= 0),
        ImageUrl NVARCHAR(1000) NOT NULL,
        BlobName NVARCHAR(500) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Products_Categories FOREIGN KEY (CategoryId)
            REFERENCES dbo.Categories(Id) ON DELETE NO ACTION
    );
    CREATE INDEX IX_Products_CategoryId ON dbo.Products(CategoryId);
END;
GO

-- 4. Orders Table
IF OBJECT_ID('dbo.Orders', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Orders (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        OrderNumber NVARCHAR(64) NOT NULL UNIQUE,
        UserId INT NOT NULL,
        TotalAmount DECIMAL(12, 2) NOT NULL CHECK (TotalAmount >= 0),
        Currency NVARCHAR(10) NOT NULL DEFAULT 'INR',
        OrderStatus NVARCHAR(30) NOT NULL DEFAULT 'Confirmed'
            CHECK (OrderStatus IN ('Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled')),
        ShippingAddress NVARCHAR(500) NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Orders_Users FOREIGN KEY (UserId)
            REFERENCES dbo.Users(Id) ON DELETE NO ACTION
    );
    CREATE INDEX IX_Orders_UserId ON dbo.Orders(UserId);
END;
GO

-- 5. OrderItems Table
IF OBJECT_ID('dbo.OrderItems', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrderItems (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        OrderId INT NOT NULL,
        ProductId INT NOT NULL,
        ProductName NVARCHAR(200) NOT NULL,
        UnitPrice DECIMAL(12, 2) NOT NULL CHECK (UnitPrice >= 0),
        Quantity INT NOT NULL CHECK (Quantity > 0),
        LineTotal DECIMAL(12, 2) NOT NULL CHECK (LineTotal >= 0),
        CONSTRAINT FK_OrderItems_Orders FOREIGN KEY (OrderId)
            REFERENCES dbo.Orders(Id) ON DELETE CASCADE,
        CONSTRAINT FK_OrderItems_Products FOREIGN KEY (ProductId)
            REFERENCES dbo.Products(Id) ON DELETE NO ACTION
    );
    CREATE INDEX IX_OrderItems_OrderId ON dbo.OrderItems(OrderId);
END;
GO

-- 6. Transactions Table (Payment Records)
IF OBJECT_ID('dbo.Transactions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Transactions (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        OrderId INT NOT NULL,
        Gateway NVARCHAR(30) NOT NULL CHECK (Gateway IN ('Razorpay', 'Stripe')),
        GatewayMode NVARCHAR(30) NOT NULL CHECK (GatewayMode IN ('razorpay_test', 'stripe_test', 'simulated')),
        GatewayOrderId NVARCHAR(200) NULL,
        GatewayPaymentId NVARCHAR(200) NOT NULL,
        Amount DECIMAL(12, 2) NOT NULL CHECK (Amount >= 0),
        Currency NVARCHAR(10) NOT NULL DEFAULT 'INR',
        Status NVARCHAR(30) NOT NULL DEFAULT 'Succeeded'
            CHECK (Status IN ('Initiated', 'Succeeded', 'Failed', 'Refunded')),
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Transactions_Orders FOREIGN KEY (OrderId)
            REFERENCES dbo.Orders(Id) ON DELETE CASCADE
    );
    CREATE INDEX IX_Transactions_OrderId ON dbo.Transactions(OrderId);
END;
GO
