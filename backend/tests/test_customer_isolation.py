# Test Case 10: Customer attempting to access another customer's data
def test_customer_data_isolation(client):
    # Customer A: cust_demo
    # Customer B: cust_ineligible

    headers_a = {"X-Customer-Id": "cust_demo"}
    headers_b = {"X-Customer-Id": "cust_ineligible"}

    # Fetch profile as Customer A
    profile_a = client.get("/api/v1/me", headers=headers_a).json()
    assert profile_a["id"] == "cust_demo"
    assert profile_a["email"] == "aarav.patel@example.com"

    # Fetch profile as Customer B
    profile_b = client.get("/api/v1/me", headers=headers_b).json()
    assert profile_b["id"] == "cust_ineligible"
    assert profile_b["email"] == "rohan.shah@example.com"

    # Orders isolation
    orders_a = client.get("/api/v1/orders", headers=headers_a).json()
    for ord_item in orders_a:
        assert ord_item["customer_id"] == "cust_demo"

    # Customer B trying to fetch Customer A's order by ID must be rejected (404/Not Found)
    if orders_a:
        order_id_a = orders_a[0]["id"]
        res_cross = client.get(f"/api/v1/orders/{order_id_a}", headers=headers_b)
        assert res_cross.status_code == 404
        assert "not found or access denied" in res_cross.json()["detail"].lower()

    # Cross-customer idempotency key hijacking test:
    # A redemption with customer A's key attempted by customer B must be forbidden (403)
    idem_key = "cross_cust_key_99"
    req_a = {
        "customer_id": "cust_demo",
        "points_to_redeem": 50,
        "idempotency_key": idem_key,
    }
    client.post("/api/v1/loyalty/redemptions/demo", json=req_a, headers=headers_a)

    req_b = {
        "customer_id": "cust_ineligible",
        "points_to_redeem": 50,
        "idempotency_key": idem_key,
    }
    res_b = client.post("/api/v1/loyalty/redemptions/demo", json=req_b, headers=headers_b)
    assert res_b.status_code == 403
    assert "access violation" in res_b.json()["detail"].lower()


def test_unique_email_and_phone_on_registration(client):
    import uuid

    unique_suffix = uuid.uuid4().hex[:6]
    unique_digits = f"99{int(uuid.uuid4().hex[:8], 16) % 100000000:08d}"
    other_digits = f"98{int(uuid.uuid4().hex[:8], 16) % 100000000:08d}"
    primary_email = f"unique_{unique_suffix}@thehub.in"
    other_email = f"other_{unique_suffix}@thehub.in"

    # 1. Unique email and phone succeeds
    create_res = client.post(
        "/api/v1/register",
        json={
            "first_name": "Karan",
            "last_name": "Kapoor",
            "email": primary_email,
            "phone": f"+91 {unique_digits[:5]} {unique_digits[5:]}",
        },
    )
    assert create_res.status_code == 200
    assert create_res.json()["email"] == primary_email

    # 2. Same email (different case, different phone) returns 409
    dup_email_res = client.post(
        "/api/v1/register",
        json={
            "first_name": "Another",
            "last_name": "Person",
            "email": primary_email.upper(),
            "phone": f"+91 {other_digits}",
        },
    )
    assert dup_email_res.status_code == 409
    assert "email" in dup_email_res.json()["detail"].lower()

    # 3. Same phone (different formatting, different email) returns 409
    dup_phone_res = client.post(
        "/api/v1/register",
        json={
            "first_name": "Third",
            "last_name": "Person",
            "email": other_email,
            "phone": unique_digits,
        },
    )
    assert dup_phone_res.status_code == 409
    assert "mobile number" in dup_phone_res.json()["detail"].lower()


def test_unique_email_and_phone_on_pos_otp_enrollment(client):
    import uuid

    unique_suffix = uuid.uuid4().hex[:6]
    unique_digits = f"97{int(uuid.uuid4().hex[:8], 16) % 100000000:08d}"
    other_digits = f"96{int(uuid.uuid4().hex[:8], 16) % 100000000:08d}"
    primary_email = f"pos_{unique_suffix}@thehub.in"

    # Enroll first customer via POS OTP
    send_res = client.post(
        "/api/v1/staff/customers/send-otp",
        json={"name": "Meera Joshi", "phone": unique_digits},
    )
    assert send_res.status_code == 200
    otp = send_res.json()["mock_otp"]

    create_res = client.post(
        "/api/v1/staff/customers/create-with-otp",
        json={
            "name": "Meera Joshi",
            "phone": unique_digits,
            "otp": otp,
            "email": primary_email,
        },
    )
    assert create_res.status_code == 200

    # Duplicate phone on send-otp -> 409
    dup_send = client.post(
        "/api/v1/staff/customers/send-otp",
        json={"name": "Duplicate User", "phone": f"+91{unique_digits}"},
    )
    assert dup_send.status_code == 409
    assert "already registered" in dup_send.json()["detail"].lower()

    # Duplicate phone on create-with-otp -> 409
    dup_create_phone = client.post(
        "/api/v1/staff/customers/create-with-otp",
        json={
            "name": "Duplicate User",
            "phone": unique_digits,
            "otp": "123456",
            "email": f"fresh_{unique_suffix}@thehub.in",
        },
    )
    assert dup_create_phone.status_code == 409
    assert "mobile number" in dup_create_phone.json()["detail"].lower()

    # Duplicate email on create-with-otp -> 409
    dup_create_email = client.post(
        "/api/v1/staff/customers/create-with-otp",
        json={
            "name": "Second User",
            "phone": other_digits,
            "otp": "123456",
            "email": primary_email.upper(),
        },
    )
    assert dup_create_email.status_code == 409
    assert "email" in dup_create_email.json()["detail"].lower()
