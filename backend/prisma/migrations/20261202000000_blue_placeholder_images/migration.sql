-- Data only: switch the yellow placehold.co placeholders to the blue theme.

UPDATE "Category" SET "imageUrl" = replace("imageUrl", '/FFC727/1C1A14', '/DCEAF7/0B3D6B')
WHERE "imageUrl" LIKE '%placehold.co/%FFC727/1C1A14%';

UPDATE "Brand" SET "logoUrl" = replace("logoUrl", '/FFC727/1C1A14', '/DCEAF7/0B3D6B')
WHERE "logoUrl" LIKE '%placehold.co/%FFC727/1C1A14%';

UPDATE "ProductImage" SET "url" = replace("url", '/FFC727/1C1A14', '/DCEAF7/0B3D6B')
WHERE "url" LIKE '%placehold.co/%FFC727/1C1A14%';

UPDATE "Banner" SET "imageUrl" = replace("imageUrl", '/FFC727/1C1A14', '/DCEAF7/0B3D6B')
WHERE "imageUrl" LIKE '%placehold.co/%FFC727/1C1A14%';

UPDATE "OrderItem" SET "imageUrl" = replace("imageUrl", '/FFC727/1C1A14', '/DCEAF7/0B3D6B')
WHERE "imageUrl" LIKE '%placehold.co/%FFC727/1C1A14%';

UPDATE "Vendor" SET "logoUrl" = replace("logoUrl", '/FFC727/1C1A14', '/DCEAF7/0B3D6B')
WHERE "logoUrl" LIKE '%placehold.co/%FFC727/1C1A14%';

UPDATE "User" SET "avatarUrl" = replace("avatarUrl", '/FFC727/1C1A14', '/DCEAF7/0B3D6B')
WHERE "avatarUrl" LIKE '%placehold.co/%FFC727/1C1A14%';

