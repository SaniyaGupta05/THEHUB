import React, { useState, useEffect } from "react";
import {
  Package,
  Search,
  RefreshCw,
  MapPin,
  Phone,
  Mail,
  User,
  ShoppingBag,
  Store,
  Smartphone,
  CheckCircle2,
  Clock,
  Truck,
  XCircle,
  Coins,
  AlertCircle,
} from "lucide-react";

interface OrderItem {
  product_id?: string;
  variant_id?: string;
  product_title: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  image?: string | null;
}

interface ShippingAddress {
  full_name?: string;
  phone?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
}

interface AdminOrder {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_tier: string;
  channel: string;
  status: string;
  payment_method: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  shipping: number;
  discount_amount: number;
  points_redeemed: number;
  points_earned_estimated: number;
  total_amount: number;
  shipping_address: ShippingAddress;
  created_at: string;
}

interface OrdersSummary {
  total_orders: number;
  online_orders_count: number;
  in_store_orders_count: number;
  online_revenue_inr: number;
  pending_online_orders: number;
}

interface AdminOrdersProps {
  apiBase: string;
  sessionToken?: string;
}

const ORDER_STATUSES = ["Confirmed", "Packed", "Shipped", "Delivered", "Cancelled"];

const getStatusStyle = (status: string): { bg: string; color: string; border: string } => {
  switch ((status || "").toLowerCase()) {
    case "delivered":
      return { bg: "#ecfdf5", color: "#065f46", border: "#a7f3d0" };
    case "shipped":
      return { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" };
    case "packed":
      return { bg: "#fef3c7", color: "#92400e", border: "#fde68a" };
    case "cancelled":
      return { bg: "#fef2f2", color: "#991b1b", border: "#fecaca" };
    default:
      return { bg: "#fefce8", color: "#854d0e", border: "#fef08a" };
  }
};

export const AdminOrders: React.FC<AdminOrdersProps> = ({ apiBase, sessionToken }) => {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [summary, setSummary] = useState<OrdersSummary>({
    total_orders: 0,
    online_orders_count: 0,
    in_store_orders_count: 0,
    online_revenue_inr: 0,
    pending_online_orders: 0,
  });
  const [channelFilter, setChannelFilter] = useState<"online" | "all" | "in_store_pos">("online");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string>("");

  const getCandidateUrls = (path: string) => {
    const isLocal =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
    return [
      `${apiBase}${path}`,
      `/api/v1${path}`,
      ...(isLocal ? [`http://localhost:8000/api/v1${path}`] : []),
    ];
  };

  const fetchOrders = async (channel: string = channelFilter) => {
    setLoading(true);
    setErrorMsg("");
    try {
      const qs = channel === "all" ? "" : `?channel=${encodeURIComponent(channel)}`;
      const endpoints = getCandidateUrls(`/admin/orders${qs}`);
      let fetched = false;

      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, {
            headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
          });
          if (res.ok) {
            const data = await res.json();
            const list: AdminOrder[] = data.orders || [];
            setOrders(list);
            if (data.summary) setSummary(data.summary);
            if (list.length > 0) {
              setSelectedOrderId((prev) =>
                prev && list.some((o) => o.id === prev) ? prev : list[0].id
              );
            } else {
              setSelectedOrderId(null);
            }
            fetched = true;
            break;
          }
        } catch {
          // try next fallback endpoint
        }
      }

      if (!fetched) {
        setErrorMsg("Unable to fetch orders from backend. Please check server connection.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders(channelFilter);
  }, [channelFilter]);

  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    setUpdatingStatus(true);
    setStatusFeedback("");
    setErrorMsg("");
    try {
      const endpoints = getCandidateUrls(`/admin/orders/${encodeURIComponent(orderId)}/status`);
      let updated = false;
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
            },
            body: JSON.stringify({ status: newStatus }),
          });
          if (res.ok) {
            const data = await res.json();
            setOrders((prev) =>
              prev.map((o) => (o.id === orderId ? { ...o, status: data.status } : o))
            );
            setStatusFeedback(data.message || `Status updated to ${data.status}`);
            updated = true;
            break;
          } else {
            const err = await res.json().catch(() => ({}));
            setErrorMsg(err.detail || "Failed to update order status.");
            updated = true;
            break;
          }
        } catch {
          // try next
        }
      }
      if (!updated) {
        setErrorMsg("Unable to reach server to update order status.");
      }
    } finally {
      setUpdatingStatus(false);
    }
  };

  const visibleOrders = orders.filter((o) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (o.order_number || "").toLowerCase().includes(q) ||
      (o.customer_name || "").toLowerCase().includes(q) ||
      (o.customer_phone || "").toLowerCase().includes(q) ||
      (o.items || []).some((it) => (it.product_title || "").toLowerCase().includes(q))
    );
  });

  const selectedOrder =
    visibleOrders.find((o) => o.id === selectedOrderId) || visibleOrders[0] || null;

  const formatDate = (iso: string) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.6rem" }}>
      {/* Top KPI Summary Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "1rem",
        }}
      >
        <div className="hub-luxury-card" style={{ padding: "1.2rem 1.4rem" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", textTransform: "uppercase", color: "#b8860b", letterSpacing: "0.6px" }}>
            Mobile App Orders
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: "900", color: "#0a0a0a", marginTop: "0.25rem" }}>
            {summary.online_orders_count}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#6b7280", marginTop: "2px" }}>
            Orders placed from smartphone app
          </div>
        </div>

        <div className="hub-luxury-card" style={{ padding: "1.2rem 1.4rem" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", textTransform: "uppercase", color: "#d97706", letterSpacing: "0.6px" }}>
            Pending Fulfillment
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: "900", color: "#b45309", marginTop: "0.25rem" }}>
            {summary.pending_online_orders}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#6b7280", marginTop: "2px" }}>
            Confirmed / Packed / Shipped
          </div>
        </div>

        <div className="hub-luxury-card" style={{ padding: "1.2rem 1.4rem" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", textTransform: "uppercase", color: "#059669", letterSpacing: "0.6px" }}>
            Mobile App Revenue
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: "900", color: "#065f46", marginTop: "0.25rem" }}>
            ₹{summary.online_revenue_inr.toLocaleString("en-IN")}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#6b7280", marginTop: "2px" }}>
            Net value after points discounts
          </div>
        </div>

        <div className="hub-luxury-card" style={{ padding: "1.2rem 1.4rem" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", textTransform: "uppercase", color: "#4b5563", letterSpacing: "0.6px" }}>
            In-Store POS Bills
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: "900", color: "#111827", marginTop: "0.25rem" }}>
            {summary.in_store_orders_count}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#6b7280", marginTop: "2px" }}>
            Counter invoices synced to app
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div
        className="hub-glass-panel"
        style={{
          padding: "1rem 1.25rem",
          display: "flex",
          flexWrap: "wrap",
          gap: "1rem",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {[
            { id: "online" as const, label: "Mobile App Orders", icon: <Smartphone size={14} /> },
            { id: "all" as const, label: "All Orders", icon: <Package size={14} /> },
            { id: "in_store_pos" as const, label: "In-Store POS", icon: <Store size={14} /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChannelFilter(tab.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.5rem 0.95rem",
                borderRadius: "9999px",
                border: channelFilter === tab.id ? "none" : "1px solid #d1d5db",
                background:
                  channelFilter === tab.id
                    ? "linear-gradient(135deg, #d4af37, #b8860b)"
                    : "#ffffff",
                color: channelFilter === tab.id ? "#ffffff" : "#374151",
                fontWeight: "700",
                fontSize: "0.8rem",
                cursor: "pointer",
              }}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: "0.6rem", flex: "1 1 280px", maxWidth: "460px" }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search
              size={16}
              color="#9ca3af"
              style={{ position: "absolute", left: "12px", top: "11px" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, customer, phone, or product..."
              style={{
                width: "100%",
                padding: "0.55rem 0.9rem 0.55rem 2.3rem",
                borderRadius: "8px",
                border: "1px solid #d1d5db",
                fontSize: "0.84rem",
                outline: "none",
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => fetchOrders(channelFilter)}
            disabled={loading}
            className="btn-luxury-secondary"
            style={{ padding: "0.55rem 0.9rem", borderRadius: "8px", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
          >
            <RefreshCw size={15} className={loading ? "pulse-indicator" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: "0.85rem 1.1rem",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            borderRadius: "8px",
            color: "#991b1b",
            fontSize: "0.85rem",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
          }}
        >
          <AlertCircle size={17} /> {errorMsg}
        </div>
      )}

      {/* Master-Detail Orders View */}
      {visibleOrders.length === 0 ? (
        <div
          className="hub-glass-panel"
          style={{ padding: "4rem 2rem", textAlign: "center", color: "#6b7280" }}
        >
          <Package size={40} color="#d4af37" style={{ margin: "0 auto 0.8rem", opacity: 0.8 }} />
          <div style={{ fontSize: "1.1rem", fontWeight: "800", color: "#111827" }}>
            No orders found
          </div>
          <div style={{ fontSize: "0.85rem", marginTop: "0.3rem" }}>
            {channelFilter === "online"
              ? "Orders placed from the customer mobile app will appear here automatically."
              : "Try clearing your search or switching channels."}
          </div>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(300px, 0.95fr) minmax(380px, 1.35fr)",
            gap: "1.5rem",
            alignItems: "start",
          }}
        >
          {/* Left Column: Orders List */}
          <div
            className="hub-glass-panel"
            style={{
              padding: "0.75rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
              maxHeight: "75vh",
              overflowY: "auto",
            }}
          >
            {visibleOrders.map((order) => {
              const isSelected = selectedOrder?.id === order.id;
              const badge = getStatusStyle(order.status);
              const isOnline = order.channel === "online";
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrderId(order.id);
                    setStatusFeedback("");
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "0.95rem 1rem",
                    borderRadius: "10px",
                    border: isSelected ? "1.5px solid #d4af37" : "1px solid #e5e7eb",
                    background: isSelected ? "#fffbeb" : "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.45rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontWeight: "800", color: "#111827", fontSize: "0.88rem" }}>
                      {order.order_number}
                    </span>
                    <span
                      style={{
                        fontSize: "0.68rem",
                        fontWeight: "800",
                        padding: "2px 8px",
                        borderRadius: "9999px",
                        background: badge.bg,
                        color: badge.color,
                        border: `1px solid ${badge.border}`,
                      }}
                    >
                      {order.status}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.8rem", color: "#374151" }}>
                    <span style={{ fontWeight: "700" }}>{order.customer_name}</span>
                    <span style={{ fontWeight: "900", color: "#111827" }}>
                      ₹{order.total_amount.toLocaleString("en-IN")}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.72rem", color: "#6b7280" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      {isOnline ? <Smartphone size={12} color="#b8860b" /> : <Store size={12} color="#4b5563" />}
                      {isOnline ? "Mobile App" : "In-Store POS"} • {order.items?.length || 0} item(s)
                    </span>
                    <span>{formatDate(order.created_at)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Selected Order Full Details */}
          {selectedOrder && (
            <div className="hub-glass-panel" style={{ padding: "1.6rem", display: "flex", flexDirection: "column", gap: "1.4rem" }}>
              {/* Order Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #e5e7eb", paddingBottom: "1rem" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        fontWeight: "800",
                        padding: "2px 8px",
                        borderRadius: "4px",
                        background: selectedOrder.channel === "online" ? "#fef3c7" : "#f3f4f6",
                        color: selectedOrder.channel === "online" ? "#92400e" : "#374151",
                        textTransform: "uppercase",
                      }}
                    >
                      {selectedOrder.channel === "online" ? "Mobile App Order" : "In-Store POS Bill"}
                    </span>
                    <span style={{ fontSize: "0.76rem", color: "#6b7280" }}>
                      {formatDate(selectedOrder.created_at)}
                    </span>
                  </div>
                  <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: "900", color: "#111827" }}>
                    {selectedOrder.order_number}
                  </h2>
                </div>

                {(() => {
                  const st = getStatusStyle(selectedOrder.status);
                  return (
                    <span
                      style={{
                        padding: "0.35rem 0.9rem",
                        borderRadius: "9999px",
                        fontSize: "0.78rem",
                        fontWeight: "800",
                        background: st.bg,
                        color: st.color,
                        border: `1px solid ${st.border}`,
                      }}
                    >
                      {selectedOrder.status}
                    </span>
                  );
                })()}
              </div>

              {/* Fulfillment Status Controls */}
              <div style={{ background: "#f9fafb", padding: "1rem", borderRadius: "10px", border: "1px solid #e5e7eb" }}>
                <div style={{ fontSize: "0.74rem", fontWeight: "800", textTransform: "uppercase", color: "#374151", marginBottom: "0.6rem" }}>
                  Update Order Fulfillment Status
                </div>
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                  {ORDER_STATUSES.map((st) => {
                    const active = selectedOrder.status.toLowerCase() === st.toLowerCase();
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingStatus || active}
                        onClick={() => handleUpdateStatus(selectedOrder.id, st)}
                        style={{
                          padding: "0.4rem 0.85rem",
                          borderRadius: "6px",
                          fontSize: "0.76rem",
                          fontWeight: "700",
                          cursor: active ? "default" : "pointer",
                          border: active ? "1.5px solid #b8860b" : "1px solid #d1d5db",
                          background: active ? "#111827" : "#ffffff",
                          color: active ? "#fbbf24" : "#374151",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.3rem",
                        }}
                      >
                        {st === "Confirmed" && <Clock size={12} />}
                        {st === "Packed" && <Package size={12} />}
                        {st === "Shipped" && <Truck size={12} />}
                        {st === "Delivered" && <CheckCircle2 size={12} />}
                        {st === "Cancelled" && <XCircle size={12} />}
                        {st}
                      </button>
                    );
                  })}
                </div>
                {statusFeedback && (
                  <div style={{ marginTop: "0.55rem", fontSize: "0.76rem", color: "#059669", fontWeight: "700" }}>
                    ✓ {statusFeedback}
                  </div>
                )}
              </div>

              {/* Customer & Delivery Address */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div style={{ padding: "1rem", borderRadius: "10px", border: "1px solid #e5e7eb", background: "#ffffff" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: "800", textTransform: "uppercase", color: "#b8860b", marginBottom: "0.5rem" }}>
                    Customer Info
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.82rem", color: "#374151" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: "800", color: "#111827" }}>
                      <User size={14} color="#b8860b" /> {selectedOrder.customer_name} ({selectedOrder.customer_tier})
                    </div>
                    {selectedOrder.customer_phone && (
                      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                        <Phone size={13} color="#6b7280" /> {selectedOrder.customer_phone}
                      </div>
                    )}
                    {selectedOrder.customer_email && (
                      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                        <Mail size={13} color="#6b7280" /> {selectedOrder.customer_email}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ padding: "1rem", borderRadius: "10px", border: "1px solid #e5e7eb", background: "#ffffff" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: "800", textTransform: "uppercase", color: "#b8860b", marginBottom: "0.5rem" }}>
                    Delivery / Store Address
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "0.4rem", fontSize: "0.82rem", color: "#374151", lineHeight: "1.45" }}>
                    <MapPin size={14} color="#b8860b" style={{ marginTop: "2px", flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: "700", color: "#111827" }}>
                        {selectedOrder.shipping_address?.full_name || selectedOrder.customer_name}
                      </div>
                      <div>{selectedOrder.shipping_address?.street || "—"}</div>
                      <div>
                        {[
                          selectedOrder.shipping_address?.city,
                          selectedOrder.shipping_address?.state,
                          selectedOrder.shipping_address?.pincode,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                      {selectedOrder.shipping_address?.phone && (
                        <div style={{ color: "#6b7280", marginTop: "2px" }}>
                          Tel: {selectedOrder.shipping_address.phone}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Ordered Items */}
              <div>
                <div style={{ fontSize: "0.74rem", fontWeight: "800", textTransform: "uppercase", color: "#374151", marginBottom: "0.6rem" }}>
                  Ordered Garments & Items ({selectedOrder.items?.length || 0})
                </div>
                <div style={{ border: "1px solid #e5e7eb", borderRadius: "10px", overflow: "hidden" }}>
                  {(selectedOrder.items || []).map((item, idx) => (
                    <div
                      key={`${item.product_id || idx}-${item.variant_id || idx}`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.8rem",
                        padding: "0.75rem 1rem",
                        borderBottom:
                          idx < selectedOrder.items.length - 1 ? "1px solid #f3f4f6" : "none",
                        background: "#ffffff",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.product_title}
                            style={{ width: "44px", height: "44px", borderRadius: "6px", objectFit: "cover", border: "1px solid #e5e7eb" }}
                          />
                        ) : (
                          <div
                            style={{
                              width: "44px",
                              height: "44px",
                              borderRadius: "6px",
                              background: "#f3f4f6",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <ShoppingBag size={18} color="#9ca3af" />
                          </div>
                        )}
                        <div>
                          <div style={{ fontWeight: "700", fontSize: "0.86rem", color: "#111827" }}>
                            {item.product_title}
                          </div>
                          <div style={{ fontSize: "0.74rem", color: "#6b7280" }}>
                            Qty: {item.quantity} × ₹{Number(item.unit_price || 0).toLocaleString("en-IN")}
                          </div>
                        </div>
                      </div>
                      <div style={{ fontWeight: "800", fontSize: "0.9rem", color: "#111827" }}>
                        ₹{Number(item.total_price || 0).toLocaleString("en-IN")}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment & HUBKLUB Points Breakdown */}
              <div style={{ background: "#111827", color: "#ffffff", borderRadius: "10px", padding: "1.1rem 1.25rem", display: "flex", flexDirection: "column", gap: "0.45rem", fontSize: "0.84rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", color: "#d1d5db" }}>
                  <span>Subtotal</span>
                  <span>₹{selectedOrder.subtotal.toLocaleString("en-IN")}</span>
                </div>
                {selectedOrder.shipping > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#d1d5db" }}>
                    <span>Shipping</span>
                    <span>₹{selectedOrder.shipping.toLocaleString("en-IN")}</span>
                  </div>
                )}
                {selectedOrder.tax > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#d1d5db" }}>
                    <span>Estimated Tax</span>
                    <span>₹{selectedOrder.tax.toLocaleString("en-IN")}</span>
                  </div>
                )}
                {selectedOrder.points_redeemed > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#34d399", fontWeight: "700" }}>
                    <span>HUBKLUB Points Redeemed ({selectedOrder.points_redeemed} pts)</span>
                    <span>-₹{selectedOrder.discount_amount.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div style={{ borderTop: "1px solid #374151", paddingTop: "0.55rem", marginTop: "0.2rem", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.95rem" }}>Total Order Value</div>
                    <div style={{ fontSize: "0.72rem", color: "#9ca3af" }}>Payment: {selectedOrder.payment_method}</div>
                  </div>
                  <div style={{ fontSize: "1.45rem", fontWeight: "900", color: "#fbbf24" }}>
                    ₹{selectedOrder.total_amount.toLocaleString("en-IN")}
                  </div>
                </div>
                <div style={{ marginTop: "0.35rem", padding: "0.45rem 0.7rem", background: "rgba(255,255,255,0.08)", borderRadius: "6px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.76rem" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", color: "#d1d5db" }}>
                    <Coins size={14} color="#fbbf24" /> HUBKLUB Points Earned
                  </span>
                  <span style={{ fontWeight: "800", color: "#fbbf24" }}>
                    +{selectedOrder.points_earned_estimated} pts
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
