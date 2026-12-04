def test_cart_workflow(client):
    headers = {"X-Customer-Id": "cust_test_cart"}

    # 1. Cart should start empty
    res = client.get("/api/v1/cart", headers=headers)
    assert res.status_code == 200
    cart = res.json()
    assert cart["subtotal"] == 0.0
    assert len(cart["items"]) == 0

    # 2. Add an available item (Prithvi Kurta Medium - ₹15,195)
    add_payload = {
        "product_id": "prod_1",
        "variant_id": "var_1_m",
        "quantity": 1,
    }
    res = client.post("/api/v1/cart/items", json=add_payload, headers=headers)
    assert res.status_code == 200
    cart = res.json()
    assert len(cart["items"]) == 1
    assert cart["subtotal"] == 15195.0
    assert cart["shipping_fee"] == 0.0  # Orders > ₹2,000 get free shipping
    assert cart["total"] == 15195.0
    assert cart["items"][0]["size"] == "40 (M)"

    # 3. Add out-of-stock variant should fail with 400
    oos_payload = {
        "product_id": "prod_1",
        "variant_id": "var_1_xl",  # Marked available: false
        "quantity": 1,
    }
    res = client.post("/api/v1/cart/items", json=oos_payload, headers=headers)
    assert res.status_code == 400
    assert "out of stock" in res.json()["detail"].lower()

    # 4. Update quantity
    item_id = cart["items"][0]["id"]
    res = client.patch(f"/api/v1/cart/items/{item_id}", json={"quantity": 2}, headers=headers)
    assert res.status_code == 200
    cart = res.json()
    assert cart["items"][0]["quantity"] == 2
    assert cart["subtotal"] == 15195.0 * 2

    # 5. Remove item
    res = client.delete(f"/api/v1/cart/items/{item_id}", headers=headers)
    assert res.status_code == 200
    cart = res.json()
    assert len(cart["items"]) == 0
    assert cart["subtotal"] == 0.0

def test_demo_checkout_flow(client):
    headers = {"X-Customer-Id": "cust_test_checkout"}

    # Add item to cart first
    client.post(
        "/api/v1/cart/items",
        json={"product_id": "prod_2", "variant_id": "var_2_m", "quantity": 1},
        headers=headers,
    )

    # Checkout request
    checkout_payload = {
        "customer_id": "cust_test_checkout",
        "shipping_address": {
            "full_name": "Test Customer",
            "phone": "+91 99999 11111",
            "street": "100 Palace Road",
            "city": "Vadodara",
            "state": "Gujarat",
            "pincode": "390001",
            "country": "India",
        },
        "points_to_redeem": 0,
        "idempotency_key": "chk_demo_key_99",
    }

    res = client.post("/api/v1/checkout/demo", json=checkout_payload, headers=headers)
    assert res.status_code == 200
    order = res.json()
    assert order["is_demo"] is True
    assert "Confirmed" in order["status"]
    assert order["customer_id"] == "cust_test_checkout"
    assert order["total_amount"] == 12850.0
    assert len(order["items"]) == 1

    # Cart should now be empty after checkout
    cart_res = client.get("/api/v1/cart", headers=headers)
    assert len(cart_res.json()["items"]) == 0


def test_admin_orders_visibility_and_status_update(client):
    headers = {"X-Customer-Id": "cust_demo"}

    # 1. Place a mobile app order via cart + demo checkout
    add_res = client.post(
        "/api/v1/cart/items",
        json={"product_id": "prod_1", "variant_id": "var_1_m", "quantity": 1},
        headers=headers,
    )
    assert add_res.status_code == 200

    checkout_res = client.post(
        "/api/v1/checkout/demo",
        json={
            "customer_id": "cust_demo",
            "shipping_address": {
                "full_name": "Aarav Patel",
                "phone": "+91 98250 12345",
                "street": "14 Alkapuri Chambers, R.C. Dutt Road",
                "city": "Vadodara",
                "state": "Gujarat",
                "pincode": "390007",
                "country": "India",
            },
            "points_to_redeem": 0,
            "idempotency_key": "chk_admin_orders_vis_01",
        },
        headers=headers,
    )
    assert checkout_res.status_code == 200
    created_order = checkout_res.json()
    order_id = created_order["id"]
    order_number = created_order["order_number"]

    # 2. Verify order is visible on owner/admin orders endpoint
    admin_res = client.get("/api/v1/admin/orders?channel=online")
    assert admin_res.status_code == 200
    admin_data = admin_res.json()
    assert admin_data["summary"]["online_orders_count"] >= 1
    matching = [o for o in admin_data["orders"] if o["order_number"] == order_number]
    assert len(matching) == 1
    owner_order = matching[0]
    assert owner_order["channel"] == "online"
    assert owner_order["customer_name"] == "Aarav Patel"
    assert owner_order["shipping_address"]["city"] == "Vadodara"
    assert len(owner_order["items"]) == 1

    # 3. Update fulfillment status from owner portal
    patch_res = client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        json={"status": "Shipped"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "Shipped"

    # 4. Confirm customer order list reflects updated status
    cust_orders_res = client.get("/api/v1/orders", headers=headers)
    assert cust_orders_res.status_code == 200
    cust_matching = [o for o in cust_orders_res.json() if o["id"] == order_id]
    assert len(cust_matching) == 1
    assert cust_matching[0]["status"] == "Shipped"

    # 5. Reject invalid status value
    invalid_res = client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        json={"status": "UnknownStatus"},
    )
    assert invalid_res.status_code == 400
