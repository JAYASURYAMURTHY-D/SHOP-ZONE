-- =============================================================================
-- ShopZone - Azure SQL Database Seed Script (T-SQL)
-- Seeds initial product categories and the 20 core ShopZone catalog items.
-- NOTE: User/Admin accounts are created securely via registration or first-run
-- admin setup / ADMIN_BOOTSTRAP_PASSWORD env var (never hardcoded passwords).
-- =============================================================================

-- 1. Seed Categories
MERGE dbo.Categories AS target
USING (VALUES
    ('Electronics', 'electronics', 'Laptops, smartphones, televisions, and computing hardware'),
    ('Accessories', 'accessories', 'Headphones, speakers, smart watches, and power accessories'),
    ('Fashion', 'fashion', 'Apparel, handbags, footwear, ethnic wear, and travel luggage'),
    ('Home & Lifestyle', 'home-lifestyle', 'Ergonomic furniture, kitchen appliances, and lighting'),
    ('Gadgets', 'gadgets', 'Drones, DSLR cameras, and smart imaging gear')
) AS source (Name, Slug, Description)
ON target.Slug = source.Slug
WHEN NOT MATCHED THEN
    INSERT (Name, Slug, Description)
    VALUES (source.Name, source.Slug, source.Description);
GO

-- 2. Seed Products (Original 20 ShopZone Products)
DECLARE @ElectronicsId INT = (SELECT Id FROM dbo.Categories WHERE Slug = 'electronics');
DECLARE @AccessoriesId INT = (SELECT Id FROM dbo.Categories WHERE Slug = 'accessories');
DECLARE @FashionId INT = (SELECT Id FROM dbo.Categories WHERE Slug = 'fashion');
DECLARE @HomeId INT = (SELECT Id FROM dbo.Categories WHERE Slug = 'home-lifestyle');
DECLARE @GadgetsId INT = (SELECT Id FROM dbo.Categories WHERE Slug = 'gadgets');

MERGE dbo.Products AS target
USING (VALUES
    (@ElectronicsId, 'MacBook Pro', 'Apple Silicon workstation laptop with Retina display and all-day battery life.', 125000.00, 15, '/images/products/mac.jpg'),
    (@ElectronicsId, 'Asus V16 Gaming Laptop', 'High-refresh gaming laptop engineered for smooth graphics and cloud workflows.', 85000.00, 18, '/images/products/v16.webp'),
    (@ElectronicsId, 'iPhone 15', 'Flagship smartphone with advanced dual-camera system and Dynamic Island.', 78000.00, 22, '/images/products/i16.jpeg'),
    (@ElectronicsId, 'Samsung M55 Android Smartphone', 'Super AMOLED+ 5G smartphone with fast charging and pro-grade optics.', 32000.00, 30, '/images/products/m55.jpeg'),
    (@ElectronicsId, 'Samsung LED', 'Ultra-crisp 4K Smart LED TV with vibrant HDR color reproduction.', 65000.00, 12, '/images/products/Samsung%20LED.jpeg'),
    (@ElectronicsId, 'Dell Optiplex PC', 'Reliable enterprise desktop computer built for productivity and business workloads.', 16000.00, 20, '/images/products/Dell%20Optiplex%20PC.jpeg'),

    (@AccessoriesId, 'BOAT Wireless Headphones', 'Deep-bass wireless over-ear headphones with active noise isolation.', 4500.00, 45, '/images/products/boat.jpeg'),
    (@AccessoriesId, 'JBL Bluetooth Speaker', 'Portable waterproof Bluetooth speaker delivering punchy room-filling audio.', 3500.00, 40, '/images/products/jbl.jpeg'),
    (@AccessoriesId, 'Titan Smart Watch', 'AMOLED fitness smartwatch with heart-rate tracking and metallic finish.', 9000.00, 25, '/images/products/titan.jpeg'),
    (@AccessoriesId, 'Calimate Power Bank', 'High-capacity fast-charging portable power bank for travel and daily backup.', 2000.00, 60, '/images/products/calimate.jpeg'),

    (@FashionId, N'Upioiwer Men’s Jacket', 'All-weather tailored men’s casual jacket with breathable inner lining.', 3200.00, 35, '/images/products/Upioiwer.jpeg'),
    (@FashionId, N'Sabyasachi Women’s Handbag', 'Structured designer-inspired tote handbag with metallic clasp detailing.', 4800.00, 20, '/images/products/Sabyasachi.jpeg'),
    (@FashionId, 'Bruton Running Shoes', 'Lightweight cushioned athletic running shoes built for daily training.', 5500.00, 40, '/images/products/Bruton.jpeg'),
    (@FashionId, 'Kerala Sarees', 'Traditional handloom Kerala Kasavu saree with authentic golden zari border.', 14000.00, 18, '/images/products/Kerala%20Sarees.jpeg'),
    (@FashionId, 'Frame Travelbag', 'Durable polycarbonate hard-shell cabin luggage with 360-degree spinner wheels.', 5000.00, 24, '/images/products/Frame%20Travelbag.jpeg'),

    (@HomeId, 'Back Mesh Office Chair', 'Breathable ergonomic mesh office chair with lumbar support and tilt lock.', 7500.00, 20, '/images/products/Back%20Mesh.jpeg'),
    (@HomeId, 'Kent Coffee Maker', 'Programmable drip coffee brewer with thermal carafe for home or office.', 6200.00, 28, '/images/products/Kent.jpeg'),
    (@HomeId, 'Fly Table Lamp', 'Minimalist warm-glow LED desk lamp with adjustable neck.', 1800.00, 50, '/images/products/fly.jpeg'),

    (@GadgetsId, 'Ausek Drone Camera', '4K stabilized foldable camera drone with intelligent flight modes.', 42000.00, 10, '/images/products/Ausek.jpeg'),
    (@GadgetsId, 'Canon DSLR Camera', '24.1MP APS-C DSLR camera kit with optical viewfinder and interchangeable lens.', 65000.00, 14, '/images/products/Canon.jpeg')
) AS source (CategoryId, Name, Description, Price, Stock, ImageUrl)
ON target.Name = source.Name
WHEN NOT MATCHED THEN
    INSERT (CategoryId, Name, Description, Price, Stock, ImageUrl)
    VALUES (source.CategoryId, source.Name, source.Description, source.Price, source.Stock, source.ImageUrl);
GO
