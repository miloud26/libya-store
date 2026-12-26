import React, { useEffect, useRef, useState } from "react";

import { Box, Typography, TextField, Button } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { data } from "../data.js";
import { confirmOrder } from "../confirmedOrder.js";
import deliveryZones from "../deliveryZones.json";

// Google Apps Script always answers with HTTP 200, even when the request was
// rejected (unknown function, thrown exception, missing permission, ...).
// Those answers are Google error pages, not saved orders, so a successful
// transport response alone is NOT proof that the order exists.
const ORDER_REJECTED_MARKERS = [
  "script function not found",
  "fonction de script introuvable",
  "función de secuencia de comandos no encontrada",
  "exception:",
  "exception :",
  "accounts.google.com",
  "authorization is required",
  "autorisation requise",
  "unable to open the file",
];

// The order is confirmed ONLY by the machine-readable confirmation the Apps
// Script returns after sheet.appendRow() succeeded: {"success":true}.
// Invalid JSON, an HTML rejection page, an empty body, {"success":false} or any
// other shape is "not saved" and must never be treated as a real order.
const confirmsOrderSaved = (body) => {
  let payload;

  try {
    payload = JSON.parse(body);
  } catch (parseError) {
    return false;
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return false;
  }

  return payload.success === true;
};

const orderWasSaved = async (response) => {
  let body = "";

  try {
    body = await response.text();
  } catch (readError) {
    console.warn("Could not read order response:", readError);

    return false;
  }

  const normalizedBody = body.toLowerCase();

  // Google rejection / authorization pages: never a saved order.
  if (
    ORDER_REJECTED_MARKERS.some((marker) => normalizedBody.includes(marker))
  ) {
    return false;
  }

  // Authoritative rule: only {"success":true} authorizes a confirmed order.
  return confirmsOrderSaved(body);
};

function Form({ id }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [wilayaId, setWilayaId] = useState("");
  const [communeId, setCommuneId] = useState("");
  const zones = deliveryZones.zones || [];
  const selectedZone = zones.find((z) => String(z.id) === String(wilayaId));
  const selectedCommune = selectedZone?.subzones.find((c) => String(c.id) === String(communeId));
  const commune = selectedCommune ? selectedCommune.name : "";

  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [selectedOffer /*setSelectedOffer*/] = useState("single");

  const fakeBtn = false;

  const [isDelevery] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [orderCooldown, setOrderCooldown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCrossSell, setShowCrossSell] = useState(false);
  const [showCrossPage, setShowCrossPage] = useState(false);

  const phoneInput = useRef(null);
  const isSubmittingRef = useRef(false);
  const navigate = useNavigate();

  const product = data.find((item) => item.id === id) || data[0] || {};
  const crossProduct =
    product.crossSell && product.crossSellId
      ? data.find((item) => item.id === product.crossSellId)
      : null;
  // The two-pieces free-delivery banner never shows on a product that has a
  // cross-sell, nor on a product that is itself another product's cross-sell.
  const isCrossSellTarget = data.some(
    (item) => item.crossSell && item.crossSellId === id,
  );
  const showTwoPiecesBanner = !crossProduct && !isCrossSellTarget;

  const { sku, price, delevery, url, name: title } = product;

  const normalizedPhone = phone.replace(/\s+/g, "");
  const validPhone = /^0[9]\d{8}$/.test(normalizedPhone);
  const correctNumber = Boolean(normalizedPhone) && !validPhone;
  const colors = Array.isArray(product.clr) ? product.clr : [];
  const sizes = Array.isArray(product.size) ? product.size : [];
  const isFormValid = validPhone && Boolean(name.trim()) && Boolean(wilayaId) && Boolean(commune);

  // Product l-10 only: flat delivery fee — 50 inside Tripoli, 80 outside it.
  // No per-zone fees for this product; every other product keeps its
  // subzone fee exactly as before.
  const deliveryFee =
    id === "l-10"
      ? selectedZone && selectedCommune
        ? selectedZone.name.trim() === "طرابلس"
          ? 50
          : 80
        : null
      : selectedCommune?.fee;

  useEffect(() => {
    const lastOrderTime = localStorage.getItem("lastOrderTime");

    if (!lastOrderTime) return;

    const twentyFourHours = 24 * 60 * 60 * 1000;
    const elapsedTime = Date.now() - Number(lastOrderTime);

    if (elapsedTime < twentyFourHours) {
      setOrderCooldown(true);

      const remainingTime = twentyFourHours - elapsedTime;

      const timeout = setTimeout(() => {
        localStorage.removeItem("lastOrderTime");
        localStorage.removeItem("lastOrderId");

        setOrderCooldown(false);
        setSubmitError("");
      }, remainingTime);

      return () => clearTimeout(timeout);
    }

    localStorage.removeItem("lastOrderTime");
    localStorage.removeItem("lastOrderId");

    setOrderCooldown(false);
  }, []);

  const handleSubmitOrder = async (e, crossAccepted = null) => {
    if (e) e.preventDefault();

    if (isSubmittingRef.current) {
      return;
    }

    const lastOrderTime = localStorage.getItem("lastOrderTime");
    const twentyFourHours = 24 * 60 * 60 * 1000;

    if (lastOrderTime && Date.now() - Number(lastOrderTime) < twentyFourHours) {
      setOrderCooldown(true);

      setSubmitError(
        "لقد قمت بالفعل بإرسال طلب. يمكنك إرسال طلب جديد بعد مرور 24 ساعة.",
      );

      return;
    }

    if (!validPhone) {
      phoneInput.current?.focus();
      return;
    }

    if (!name.trim()) {
      return;
    }

    if (!url) {
      setSubmitError("تعذر إرسال الطلب. رابط الإرسال غير متوفر.");
      return;
    }

    // Cross-sell (data.js: crossSell + crossSellId): before the order is
    // sent, a popup offers the second product. It stays until yes/no.
    // Yes opens the second product's full page as a scrollable overlay;
    // ordering from there sends ONE row containing both products.
    if (crossProduct && crossAccepted === null && (Number(quantity) || 1) === 1) {
      setShowCrossSell(true);
      return;
    }

    isSubmittingRef.current = true;

    setIsSubmitting(true);
    setSubmitError("");

    const orderId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 12)}`;

    try {
      const formData = new FormData();

      const now = new Date();

      formData.append(
        "date",
        `${now.getDate()}/${now.getMonth() + 1} - ${now.getHours()}H : ${now.getMinutes()}M`,
      );

      formData.append("orderId", orderId);
      formData.append(
        "product",
        crossAccepted && crossProduct ? `${title} + ${crossProduct.name}` : title,
      );
      formData.append("name", name.trim());
      formData.append("phone", normalizedPhone);
      formData.append("wilaya", selectedZone?.name || sku);
      formData.append("commune", commune);
      if (colors.length) formData.append("color", color);
      if (sizes.length) formData.append("size", size);

      const orderQty = Math.max(1, Number(quantity) || 1);

      const productQty = selectedOffer === "bundle" ? orderQty * 3 : orderQty;

      const productsPrice =
        crossAccepted && crossProduct
          ? Number(price) * orderQty + Number(crossProduct.price)
          : selectedOffer === "bundle"
            ? Number(price) * 2 * orderQty
            : Number(price) * orderQty;

      const deliveryPrice = crossAccepted || productQty >= 2 ? 0 : deliveryFee != null
        ? Number(deliveryFee)
        : delevery.trim() !== "" && !isNaN(Number(delevery)) ? Number(delevery) : 0;

      formData.append("quantity", productQty.toString());

      formData.append(
        "offer",
        crossAccepted && crossProduct
          ? `عرض خاص: ${title} + ${crossProduct.name}، توصيل مجاني`
          : selectedOffer === "bundle"
            ? "02 + 01 مجاناً"
            : "01",
      );

      formData.append("variant", [color, size].filter(Boolean).join("/"));
      formData.append("price", String(productsPrice));
      formData.append("deleveryPrice", String(deliveryPrice));
      formData.append("total", String(productsPrice + deliveryPrice));
      formData.append("prix", String(productsPrice + deliveryPrice));

      const response = await fetch(url, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Order request failed (${response.status})`);
      }

      // The order endpoint (Google Apps Script) also answers HTTP 200 when it
      // rejects the request, so the response must be confirmed as a saved order
      // before the order is treated as successful.
      const saved = await orderWasSaved(response);

      if (!saved) {
        throw new Error("Order was not confirmed by the order endpoint");
      }

      localStorage.setItem("lastOrderTime", Date.now().toString());

      localStorage.setItem("lastOrderId", orderId);

      setOrderCooldown(true);
      setSubmitError("");

      // Only a real, server-confirmed order may open the Thank You page. The
      // marker is written here and verified again by that page.
      confirmOrder({
        product: "créme psoriasis",
        quantity: productQty,
        offer:
          crossAccepted && crossProduct
            ? `عرض خاص: ${title} + ${crossProduct.name}، توصيل مجاني`
            : selectedOffer === "bundle"
              ? "02 + 01 مجاناً"
              : "01",
        total: productsPrice + deliveryPrice,
      });

      navigate("/thank-you");
    } catch (error) {
      console.error("Order error:", error);

      isSubmittingRef.current = false;

      setIsSubmitting(false);

      setSubmitError("تعذر إرسال الطلب. يرجى المحاولة مرة أخرى.");
    }
  };

  return (
    <Box>
      {isDelevery ? (
        <Box margin="50px 0">
          <Typography
            sx={{
              fontSize: "32px",
              textAlign: "center",
            }}
          >
            نعتذر، التوصيل غير متوفر لولايتكم
          </Typography>

          <Typography
            sx={{
              fontSize: "32px",
              textAlign: "center",
            }}
          >
            شكرا لكم
          </Typography>
        </Box>
      ) : (
        <Box>
          {fakeBtn ? (
            <Box margin="50px 0">
              <Typography
                sx={{
                  fontSize: "32px",
                  textAlign: "center",
                }}
              >
                {`التوصيل لولايتك ${""} غير متوفر الآن`}
              </Typography>

              <Typography
                sx={{
                  fontSize: "32px",
                  textAlign: "center",
                }}
              >
                نرجو المعذرة وشكراً
              </Typography>
            </Box>
          ) : (
            <Box
              sx={{
                width: "100%",
                direction: "rtl",
              }}
            >
              <form
                onSubmit={handleSubmitOrder}
                autoComplete="off"
                style={{
                  border: "1px solid #d9d9d9",
                  borderRadius: "4px",
                  padding: "20px 15px 16px",
                  margin: 0,
                  backgroundColor: "#fff",
                  direction: "rtl",
                  boxSizing: "border-box",
                }}
              >
                <Typography
                  sx={{
                    textAlign: "center",
                    fontSize: {
                      xs: "14px",
                      sm: "15px",
                    },
                    fontWeight: 500,
                    color: "#222",
                    lineHeight: 1.7,
                    marginBottom: "18px",
                  }}
                >
                  للطلب أدخل معلوماتك في الخانات أسفله ⬇⬇ ثم إضغط على "إضغط هنا
                  للطلب"
                </Typography>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: {
                      xs: "1fr",
                      sm: "1fr 1fr",
                    },
                    gap: "15px",
                  }}
                >
                  <TextField
                    inputRef={phoneInput}
                    required
                    fullWidth
                    type="tel"
                    inputMode="numeric"
                    variant="outlined"
                    placeholder="رقم الهاتف"
                    value={phone}
                    disabled={isSubmitting}
                    inputProps={{
                      dir: "rtl",
                      "aria-label": "رقم الهاتف",
                      maxLength: 10,
                    }}
                    onChange={(e) => setPhone(e.target.value)}
                    sx={{
                      "& .MuiOutlinedInput-root": {
                        height: "50px",
                        borderRadius: "3px",
                        fontSize: "14px",
                      },
                      "& input::placeholder": {
                        opacity: 1,
                        color: "#b7b7b7",
                      },
                    }}
                  />
                  {correctNumber && (
                    <Typography
                      sx={{
                        color: "#d32f2f",
                        fontSize: "12px",
                        textAlign: "right",
                        marginTop: "6px",
                      }}
                    >
                      أدخل رقم هاتف صحيح
                    </Typography>
                  )}
                  <TextField
                    required
                    fullWidth
                    variant="outlined"
                    placeholder="الاسم الكامل"
                    value={name}
                    disabled={isSubmitting}
                    inputProps={{
                      dir: "rtl",
                      "aria-label": "الاسم الأول",
                    }}
                    onChange={(e) => setName(e.target.value)}
                    sx={{
                      "& .MuiOutlinedInput-root": {
                        height: "50px",
                        borderRadius: "3px",
                        fontSize: "14px",
                      },
                      "& input::placeholder": {
                        opacity: 1,
                        color: "#b7b7b7",
                      },
                    }}
                  />

                  <TextField required fullWidth select variant="outlined" value={wilayaId} disabled={isSubmitting}
                    SelectProps={{ native: true }} inputProps={{ dir: "rtl", "aria-label": "المنطقة" }}
                    onChange={(e) => { setWilayaId(e.target.value); setCommuneId(""); }} sx={{"& .MuiOutlinedInput-root":{height:"50px",borderRadius:"3px",fontSize:"14px"}}}>
                    <option value="">اختر المنطقة</option>
                    {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                  </TextField>
                  <TextField required fullWidth select variant="outlined" value={communeId} disabled={isSubmitting || !selectedZone}
                    SelectProps={{ native: true }} inputProps={{ dir: "rtl", "aria-label": "المنطقة الفرعية" }}
                    onChange={(e) => setCommuneId(e.target.value)} sx={{"& .MuiOutlinedInput-root":{height:"50px",borderRadius:"3px",fontSize:"14px"}}}>
                    <option value="">اختر المنطقة الفرعية</option>
                    {(selectedZone?.subzones || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </TextField>
                  {colors.length > 0 && (
                  <Box sx={{width:"100%"}}>
                    <Typography sx={{fontSize:"14px",fontWeight:700,mb:1,textAlign:"right"}}>اللون</Typography>
                    <Box sx={{display:"flex",gap:1,flexWrap:"wrap",direction:"rtl"}}>
                      {colors.map((c) => <Box key={c} onClick={() => !isSubmitting && setColor(c)}
                        sx={{px:2.5,py:1.2,cursor:"pointer",borderRadius:"12px",fontSize:"15px",fontWeight:700,transition:"all .15s ease",boxShadow: color===c ? "0 4px 14px rgba(220,24,24,.18)" : "0 1px 3px rgba(0,0,0,.06)",
                        border: color===c ? "2px solid #dc1818" : "1px solid #ccc",
                        backgroundColor: color===c ? "#ffeded" : "#fff", color: color===c ? "#dc1818" : "#333"}}>{c}</Box>)}
                    </Box>
                  </Box>)}
                  {sizes.length > 0 && (
                  <Box sx={{width:"100%"}}>
                    <Typography sx={{fontSize:"14px",fontWeight:700,mb:1,textAlign:"right"}}>المقاس</Typography>
                    <Box sx={{display:"flex",gap:1,flexWrap:"wrap",direction:"rtl"}}>
                      {sizes.map((sz) => <Box key={sz} onClick={() => !isSubmitting && setSize(sz)}
                        sx={{minWidth:"52px",textAlign:"center",px:2,py:1.2,cursor:"pointer",borderRadius:"12px",fontSize:"16px",fontWeight:800,transition:"all .15s ease",boxShadow: size===sz ? "0 4px 14px rgba(220,24,24,.18)" : "0 1px 3px rgba(0,0,0,.06)",
                        border: size===sz ? "2px solid #dc1818" : "1px solid #ccc",
                        backgroundColor: size===sz ? "#ffeded" : "#fff", color: size===sz ? "#dc1818" : "#333"}}>{sz}</Box>)}
                    </Box>
                  </Box>)}
                </Box>

                {submitError && (
                  <Typography
                    role="alert"
                    sx={{
                      color: "#d32f2f",
                      fontSize: "13px",
                      textAlign: "right",
                      marginTop: "6px",
                    }}
                  >
                    {submitError}
                  </Typography>
                )}

                {orderCooldown && (
                  <Typography
                    sx={{
                      color: "#d32f2f",
                      fontSize: "13px",
                      textAlign: "center",
                      marginTop: "10px",
                      fontWeight: 600,
                    }}
                  ></Typography>
                )}
                {(
                  <Box
                    sx={{
                      width: "100%",
                      mt: 2,
                      mb: 2,
                      p: 2,
                      boxSizing: "border-box",
                      backgroundColor: "#f8f8f8",
                      border: "1px solid #e5e5e5",
                      borderRadius: "10px",
                      direction: "rtl",
                    }}
                  >
                    {showTwoPiecesBanner && (
                    <Box>
                      <div
                        dir="rtl"
                        style={{
                          boxSizing: "border-box",
                          width: "100%",
                          margin: "0 0 12px",
                          padding: "13px 12px",
                          background:
                            "linear-gradient(135deg, #fff8e8 0%, #ffeded 100%)",
                          border: "2px solid #e8b2a8",
                          borderRadius: "12px",
                          textAlign: "center",
                          fontFamily: "Arial, sans-serif",
                          boxShadow: "0 3px 10px rgba(160, 35, 35, 0.12)",
                          animation: "offerPulse 2s ease-in-out infinite",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "17px",
                            fontWeight: 700,
                            color: "#292929",
                            lineHeight: 1.7,
                          }}
                        >
                          اطلب قطعتين واحصل على
                        </div>

                        <div
                          style={{
                            display: "inline-block",
                            margin: "3px 0 7px",
                            padding: "5px 17px",
                            background: "#16803c",
                            color: "#ffffff",
                            borderRadius: "8px",
                            fontSize: "22px",
                            fontWeight: 900,

                            boxShadow: "0 3px 7px rgba(22,128,60,0.2)",
                          }}
                        >
                          توصيل مجاني للمنزل
                        </div>

                        <div
                          style={{
                            fontSize: "16px",
                            fontWeight: 800,
                            color: "#d71936",
                            lineHeight: 1.6,
                          }}
                        >
                          ⏳ عرض لمدة 3 أيام فقط!
                        </div>

                        <style>
                          {`
      @keyframes offerPulse {
        0%, 100% {
          transform: scale(1);
        }
        50% {
          transform: scale(1.015);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        * {
          animation: none !important;
        }
      }
    `}
                        </style>
                      </div>
                    </Box>
                    )}

                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        py: 1,
                        fontSize: "15px",
                        color: "#555",
                      }}
                    >
                      <span>سعر المنتج</span>
                      <strong style={{ color: "#222", fontWeight: 600 }}>
                        {product.price} دل
                      </strong>
                    </Box>

                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        py: 1,
                        fontSize: "15px",
                        color: "#555",
                      }}
                    >
                      <span>سعر التوصيل</span>
                      <strong style={{ color: "#dc1818", fontWeight: "bold" }}>
{(Math.max(1, Number(quantity) || 1) >= 2) ? "0 دل" : deliveryFee != null ? `${deliveryFee} دل` : ""}
                      </strong>
                    </Box>

                    {deliveryFee != null && (
                    <Box sx={{display:"flex",justifyContent:"space-between",alignItems:"center",mt:1,pt:1.5,borderTop:"1px solid #ddd",fontSize:"18px",fontWeight:700}}>
                      <span>المجموع الكلي</span>
                      <strong style={{fontSize:"21px",fontWeight:800}}>{Number(product.price) * Math.max(1, Number(quantity) || 1) + (Math.max(1, Number(quantity) || 1) >= 2 ? 0 : Number(deliveryFee))} دل</strong>
                    </Box>)}
                    {/* <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      mt: 1,
                      pt: 1.5,
                      borderTop: "1px solid #ddd",
                      fontSize: "18px",
                      fontWeight: 700,
                    }}
                  >
                    <span>المجموع</span>
                    <strong style={{ fontSize: "21px", fontWeight: 800 }}>
                      {+quantity === 1
                        ? +product.price + +product.delevery
                        : +product.price * +quantity}{" "}
                      دل{" "}
                    </strong>
                  </Box> */}
                  </Box>
                )}
                <Box
                  sx={{
                    marginTop: "18px",
                    display: "flex",
                    alignItems: "center",
                    gap: "14px",
                    direction: "rtl",
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      flexShrink: 0,
                    }}
                  >
                    <Button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() =>
                        setQuantity((q) => String(Math.max(1, Number(q) - 1)))
                      }
                      sx={{
                        minWidth: "31px",
                        width: "31px",
                        height: "31px",
                        border: "1px solid #ddd",
                        color: "#222",
                        backgroundColor: "#fff",
                        borderRadius: "2px",
                        padding: 0,
                        fontSize: "20px",
                      }}
                    >
                      −
                    </Button>

                    <Typography
                      sx={{
                        minWidth: "18px",
                        textAlign: "center",
                        fontSize: "16px",
                        fontWeight: 700,
                      }}
                    >
                      {quantity}
                    </Typography>

                    <Button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setQuantity((q) => String(Number(q) + 1))}
                      sx={{
                        minWidth: "31px",
                        width: "31px",
                        height: "31px",
                        border: "1px solid #ddd",
                        color: "#222",
                        backgroundColor: "#fff",
                        borderRadius: "2px",
                        padding: 0,
                        fontSize: "20px",
                      }}
                    >
                      +
                    </Button>
                  </Box>

                  <Button
                    disabled={!isFormValid || orderCooldown || isSubmitting}
                    variant="contained"
                    type="submit"
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: "47px",
                      margin: 0,
                      color: "#fff",
                      backgroundColor: "#000",
                      borderRadius: 0,
                      fontSize: {
                        xs: "15px",
                        sm: "16px",
                      },
                      fontWeight: 800,
                      boxShadow: "none",
                      "&:hover": {
                        backgroundColor: "#111",
                        boxShadow: "none",
                      },
                      "&.Mui-disabled": {
                        backgroundColor: "#000",
                        color: "#fff",
                        opacity: 0.65,
                      },
                    }}
                  >
                    {isSubmitting ? "جاري إرسال الطلب..." : "إضغط هنا للطلب"}
                  </Button>
                </Box>
              </form>
            </Box>
          )}
        </Box>
      )}
      {showCrossSell && crossProduct && (
        <Box dir="rtl" sx={{ position: "fixed", inset: 0, zIndex: 2000, backgroundColor: "rgba(10,18,38,0.72)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "12px" }}>
          <Box sx={{ width: "min(94vw, 520px)", maxHeight: "94dvh", overflowY: "auto", background: "linear-gradient(165deg, #fffaf2 0%, #fdeeda 55%, #fbe3c2 100%)", borderRadius: "26px", border: "2px solid #e8a34c", boxShadow: "0 30px 80px rgba(0,0,0,0.45)", padding: { xs: "18px 16px 20px", sm: "26px 28px 28px" }, textAlign: "center" }}>
            <Typography sx={{ fontSize: { xs: "15px", sm: "17px" }, fontWeight: 800, color: "#b96a12" }}>عرض خاص لك وحدك</Typography>
            <Typography sx={{ fontSize: { xs: "25px", sm: "33px" }, fontWeight: 900, color: "#0d264c", lineHeight: 1.3, marginTop: "6px" }}>
              أكمل قهوتك مع
              <br />
              {crossProduct.name}
            </Typography>
            <Box component="img" src={crossProduct.themImg} alt={crossProduct.name} sx={{ width: "min(62vw, 300px)", height: "auto", borderRadius: "20px", margin: "14px auto 4px", display: "block", boxShadow: "0 14px 34px rgba(13,38,76,0.25)" }} />
            <Typography sx={{ fontSize: { xs: "16px", sm: "18px" }, fontWeight: 700, color: "#4a3520", lineHeight: 1.7 }}>
              المنتجان معًا بـ {Number(price) + Number(crossProduct.price)} دل
              <br />
              والتوصيل مجاني، والدفع عند الاستلام
            </Typography>
            <Button type="button" disabled={isSubmitting} onClick={() => { setShowCrossSell(false); setShowCrossPage(true); }} sx={{ width: "100%", minHeight: "56px", marginTop: "16px", borderRadius: "16px", background: "linear-gradient(90deg, #e87420, #f59e0b)", color: "#fff", fontSize: { xs: "17px", sm: "19px" }, fontWeight: 900, boxShadow: "0 12px 26px rgba(232,116,32,0.4)", "&:hover": { background: "linear-gradient(90deg, #d9651a, #e88f06)" } }}>
              نعم، أرني المنتج الثاني
            </Button>
            <Button type="button" disabled={isSubmitting} onClick={() => { setShowCrossSell(false); handleSubmitOrder(null, false); }} sx={{ width: "100%", minHeight: "50px", marginTop: "10px", borderRadius: "16px", border: "2px solid #0d264c", color: "#0d264c", backgroundColor: "transparent", fontSize: { xs: "15px", sm: "16px" }, fontWeight: 800 }}>
              لا شكرًا، أكمل طلبي كما هو
            </Button>
          </Box>
        </Box>
      )}

      {showCrossPage && crossProduct && (
        <Box dir="rtl" sx={{ position: "fixed", inset: 0, zIndex: 2100, backgroundColor: "#fdf6ea", overflowY: "auto" }}>
          <Box sx={{ maxWidth: "860px", margin: "0 auto", padding: { xs: "16px 14px 110px", sm: "28px 24px 120px" }, textAlign: "center" }}>
            <Typography sx={{ fontSize: "15px", fontWeight: 800, color: "#b96a12" }}>عرض خاص: المنتجان معًا والتوصيل مجاني</Typography>
            <Typography component="h2" sx={{ fontSize: { xs: "30px", sm: "42px" }, fontWeight: 900, color: "#0d264c", lineHeight: 1.3, marginTop: "8px" }}>
              {crossProduct.name}
            </Typography>
            <Typography sx={{ fontSize: { xs: "20px", sm: "24px" }, fontWeight: 800, color: "#b96a12", marginTop: "8px" }}>
              {crossProduct.price} دل
              {crossProduct.hashprice ? (
                <span style={{ color: "#9a8a76", textDecoration: "line-through", marginInlineStart: "12px", fontSize: "0.8em" }}>
                  {crossProduct.hashprice} دل
                </span>
              ) : null}
            </Typography>
            <Box component="img" src={crossProduct.themImg} alt={crossProduct.name} sx={{ width: "min(92vw, 560px)", height: "auto", borderRadius: "24px", margin: "16px auto", display: "block", boxShadow: "0 18px 44px rgba(13,38,76,0.22)" }} />
            <Typography sx={{ fontSize: { xs: "16px", sm: "18px" }, fontWeight: 700, color: "#4a3520", lineHeight: 1.8 }}>
              {crossProduct.description}
            </Typography>
            <Box sx={{ backgroundColor: "#fff", border: "1px solid #ecd9ba", borderRadius: "18px", padding: "16px", margin: "18px auto 0", textAlign: "right" }}>
              <Typography sx={{ fontWeight: 900, color: "#0d264c", fontSize: "17px", marginBottom: "8px" }}>بياناتك جاهزة، لا تعيد إدخالها</Typography>
              <Typography sx={{ color: "#4a3520", lineHeight: 1.9, fontSize: "15px" }}>
                الاسم: {name}
                <br />
                الهاتف: {normalizedPhone}
                <br />
                المنطقة: {selectedZone?.name}{commune ? ` - ${commune}` : ""}
                <br />
                طلبك: {title} + {crossProduct.name}
                <br />
                المجموع: {Number(price) + Number(crossProduct.price)} دل والتوصيل مجاني، الدفع عند الاستلام
              </Typography>
            </Box>
            <Box component="img" src={crossProduct.descImag1} alt="تفاصيل المنتج الثاني" loading="lazy" sx={{ width: "100%", height: "auto", borderRadius: "20px", margin: "18px auto 0", display: "block" }} />
          </Box>
          <Box sx={{ position: "fixed", bottom: 0, insetInline: 0, zIndex: 2200, backgroundColor: "rgba(253,246,234,0.96)", backdropFilter: "blur(8px)", borderTop: "1px solid #ecd9ba", padding: "12px 14px calc(12px + env(safe-area-inset-bottom))" }}>
            <Box sx={{ maxWidth: "860px", margin: "0 auto" }}>
              <Button type="button" disabled={isSubmitting} onClick={() => handleSubmitOrder(null, true)} sx={{ width: "100%", minHeight: "58px", borderRadius: "16px", background: "linear-gradient(90deg, #e87420, #f59e0b)", color: "#fff", fontSize: { xs: "16px", sm: "19px" }, fontWeight: 900, boxShadow: "0 12px 26px rgba(232,116,32,0.4)", "&:hover": { background: "linear-gradient(90deg, #d9651a, #e88f06)" } }}>
                {isSubmitting ? "جاري إرسال الطلب..." : `اطلب المنتجين معًا بـ ${Number(price) + Number(crossProduct.price)} دل والتوصيل مجاني`}
              </Button>
              <Button type="button" disabled={isSubmitting} onClick={() => { setShowCrossPage(false); handleSubmitOrder(null, false); }} sx={{ width: "100%", minHeight: "46px", marginTop: "8px", borderRadius: "14px", border: "2px solid #0d264c", color: "#0d264c", backgroundColor: "transparent", fontSize: "15px", fontWeight: 800 }}>
                لا، أكمل بطلبي الأول فقط
              </Button>
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
}

export default React.memo(Form);
