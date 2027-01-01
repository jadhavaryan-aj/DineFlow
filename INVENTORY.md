# Kitchen and bar inventory

Open Inventory in the dashboard. Owners and managers can switch stations and configure stock. Kitchen and bar staff can record deliveries and waste for their station. Waiters and guests cannot view stock records.

1. Add stock in portions, bottles, pieces, grams or millilitres. Enter whole units and set an alert threshold.
2. Open Recipe on the stock row. Choose a menu item and specify how much one regular serving consumes. Variants use the regular quantity unless given a larger total. Add-ons use additional quantities. For an ingredient used only by an add-on, enter zero for regular.
3. Link additional ingredients to the same dish or share an ingredient across dishes at that station. Unlinked stock never deducts. A portion link and ingredient links on the same dish all deduct together. Unlink the portion if replacing it with ingredient tracking.
4. Use Adjust for deliveries, waste or physical counts. Count sets an absolute balance. Record notes when correcting discrepancies. History shows the latest 100 accessible movements before filtering. The database retains older entries.

Orders deduct when placed, including simulator and unpaid orders. Payment attempts do not change stock. There is no automatic refund or cancellation reversal. Correct any returned stock through a physical count. The menu hides items and options that cannot be prepared. Manual sold-out settings stay in effect after restocking. Checkout validates the full basket, including combined ingredient usage.

Juniper Social starts with illustrative balances of 30 portions per dish or mixed drink, 24 bottles per beer and 750 ml per spirit. Regular spirit servings deduct 30 ml and large servings deduct 60 ml. Cocktails use portion counts until you link ingredient recipes. Low-stock alerts appear in the dashboard.

## Maintenance

Apply database/migrations/008_inventory.sql once as dine_owner after 007. The optional database/juniper-stock.sql seeds only an empty Juniper Social inventory inside a transaction with app.demo_restaurant set to its UUID. No past orders are deducted.

After building the standalone release run these separately on the configured Mac.

- npm test
- DF_PRODUCT=inventory bash tests/capacity.sh
- DF_STOCK=1 DF_GUESTS=1000 bash tests/capacity.sh

The local inventory burst test passed 1,000 opens, 10,000 reads and 1,000 simultaneous mixed orders. Each station finished with one unit from 1,001 after 1,000 deductions. Order p95 was 3,463 ms. The independent last-portion test admitted exactly one of 20 competing requests.
