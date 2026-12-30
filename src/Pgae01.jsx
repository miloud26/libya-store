import { Box, Button, Paper, Typography } from "@mui/material";
import { ShoppingCart } from "@mui/icons-material";
import { useParams } from "react-router-dom";
import Form from "./components/Form";
import { data } from "./data";
import { useEffect, useState } from "react";

export default function Page01() {
  // The product to show comes from the route (/product/:id) and falls back to
  // the original product for the legacy /products/page01 link.
  const { id } = useParams();
  const product = data.find((item) => item.id === (id || "l-1")) || data[0];
  const [showBtn, setShowBtn] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const nextShowBtn = window.scrollY > 500;

      setShowBtn((prev) => (prev === nextShowBtn ? prev : nextShowBtn));
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const goToForm = () =>
    document
      .getElementById("order-form")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });

  const isPrayerChair = product.id === "l-10";

  if (isPrayerChair) {
    return (
      <Box className="store l10" dir="rtl">
        <Box className="topbar l10-topbar">
          الدفع عند الاستلام • توصيل 50 دل طرابلس و80 دل خارجها • قطعتان التوصيل مجاني
        </Box>

        <section className="l10-hero">
          <p className="l10-eyebrow">هدية عملية للوالدين ❤️</p>
          <h1>صلاة أريح لوالديك… وكرسي يليق بهما</h1>
          <p className="l10-lead">
            كرسي صلاة رمادي مخملي بظهر دائري ومساند ثابتة وجيب جانبي
            للمصحف، ليصلي والداك براحة واستقلالية دون مساعدة من أحد.
          </p>
          <figure className="l10-photo">
            <img src={product.themImg} alt="كرسي الصلاة الرمادي المخملي" width="1200" height="1200" loading="eager" fetchPriority="high" decoding="async" />
            <figcaption>لون واحد: رمادي مخملي كما في الصورة تمامًا</figcaption>
          </figure>

          <div className="l10-price-card">
            <div className="l10-price-row">
              <span className="l10-old">845 دل</span>
              <strong>799 دل</strong>
            </div>
            <ul className="l10-totals">
              <li><span>قطعة واحدة داخل طرابلس</span><b>799 + 50 = 849 دل عند الاستلام</b></li>
              <li><span>قطعة واحدة خارج طرابلس</span><b>799 + 80 = 879 دل عند الاستلام</b></li>
              <li className="l10-best"><span>قطعتان</span><b>799 × 2 = 1598 دل والتوصيل مجاني</b></li>
            </ul>
            <button type="button" className="l10-cta" onClick={goToForm}>اطلب الآن • الدفع عند الاستلام</button>
            <p className="l10-note">تدفع فقط عندما يصلك الطلب، وسنتصل بك للتأكيد قبل الإرسال.</p>
          </div>
        </section>

        <section className="l10-section">
          <h2>لماذا ستحبه عائلتك؟</h2>
          <div className="l10-benefits">
            <article><span>🕌</span><h3>راحة في كل صلاة</h3><p>مقعد وظهر دائري مبطنان بالمخمل، ومساند تساعد على الجلوس والقيام بثبات أكبر.</p></article>
            <article><span>📖</span><h3>جيب جانبي للمصحف</h3><p>المصحف والأذكار بجانبك دائمًا، دون قيام وبحث بعد كل صلاة.</p></article>
            <article><span>🌙</span><h3>تراويح وقيام أطول</h3><p>جلسة ثابتة ومريحة لصلاة التراويح والقيام وقراءة القرآن.</p></article>
            <article><span>🤲</span><h3>استقلالية وكرامة</h3><p>يصلي والداك بنفسهما دون انتظار من يساعدهما على النهوض.</p></article>
          </div>
        </section>

        <section className="l10-section l10-steps">
          <h2>طريقة الاستعمال</h2>
          <ol>
            <li><b>1</b><p>ضعه في ركن الصلاة المعتاد في البيت.</p></li>
            <li><b>2</b><p>اجلس مستندًا إلى الظهر الدائري والمساند.</p></li>
            <li><b>3</b><p>ضع المصحف في الجيب الجانبي وصلِّ براحتك.</p></li>
          </ol>
        </section>

        <section className="l10-section">
          <h2>اختر عرضك</h2>
          <div className="l10-offers">
            <article>
              <h3>قطعة واحدة</h3>
              <strong>799 دل</strong>
              <p>+ 50 دل توصيل طرابلس أو 80 دل خارجها</p>
              <p className="l10-offer-total">المجموع عند الاستلام: 849 أو 879 دل</p>
            </article>
            <article className="l10-offer-best">
              <span className="l10-offer-tag">الأوفر للعائلة</span>
              <h3>قطعتان: للأب والأم</h3>
              <strong>1598 دل</strong>
              <p>799 × 2 والتوصيل مجاني أينما كنت</p>
              <p className="l10-offer-total">المجموع عند الاستلام: 1598 دل فقط</p>
            </article>
          </div>
          <p className="l10-note">ما سيصلك: كرسي الصلاة الرمادي المخملي كما في الصورة، والدفع عند الاستلام.</p>
        </section>

        <Box className="content l10-content">
          <Box className="order-column" id="order-form">
            <Paper className="order-card">
              <Typography variant="h2">أكمل طلبك الآن</Typography>
              <Typography className="sub">أدخل معلوماتك وسنتصل بك لتأكيد الطلب</Typography>
              <Form id={product.id} />
            </Paper>
          </Box>

          <section className="l10-section l10-faq">
            <h2>أسئلة شائعة</h2>
            <details><summary>ما لون الكرسي؟</summary><p>رمادي مخملي، لون واحد كما يظهر في الصورة تمامًا.</p></details>
            <details><summary>كم سعر التوصيل؟</summary><p>50 دل داخل طرابلس و80 دل خارجها، ومجاني عند طلب قطعتين.</p></details>
            <details><summary>كيف أدفع؟</summary><p>الدفع عند الاستلام، تدفع فقط عندما يصلك الطلب.</p></details>
            <details><summary>لمن يناسب؟</summary><p>للوالدين وكبار السن ومن يفضل الصلاة جالسًا براحة وثبات، وللتراويح وقراءة القرآن.</p></details>
          </section>

          <Box className="description">
            <img src={product.descImag1} alt="تفاصيل كرسي الصلاة" width="1080" height="5760" loading="lazy" fetchPriority="low" decoding="async" style={{ display: "block", width: "100%", height: "auto" }} />
          </Box>
        </Box>

        <Button onClick={goToForm} className={`mobile-cta ${showBtn ? "visible" : ""}`} startIcon={<ShoppingCart />}>
          اطلب الآن • 799 دل • الدفع عند الاستلام
        </Button>
      </Box>
    );
  }

  return (
    <Box className="store" dir="rtl">
      <Box className="topbar">
        الدفع عند الاستلام متوفر • توصيل سريع إلى 58 ولاية
      </Box>

      <Box className="hero">
        <Box className="visual">

          <img
            src={product.themImg}
            alt={product.name}
            width="1000"
            height="1000"
            loading="eager"
            fetchPriority="high"
            decoding="async"
            style={{
              display: "block",
              width: "100%",
              height: "auto",
            }}
          />
        </Box>

        <Box className="details">
          <Typography component="h1">{product.name}</Typography>
          <Typography
            sx={{
              fontWeight: "bold",
              fontSize: "22px",
            }}
          >
            {product.slug}
          </Typography>

          <Box className="price">
            <span className="old">
              {product.hashprice && `${product.hashprice} دل`}
            </span>

            <strong>
              <small> {product.price && `${product.price} دل`}</small>
            </strong>
          </Box>
        </Box>
      </Box>

      <Box className="content">
        <Box className="order-column" id="order-form">
          <Paper className="order-card">
            <Typography variant="h2">أكمل طلبك الآن</Typography>

            <Typography className="sub">
              أدخل معلوماتك وسنتصل بك لتأكيد الطلب
            </Typography>

            <Form id={product.id} />
          </Paper>
        </Box>

        <Box className="description">
          <img
            src={product.descImag1}
            alt="تفاصيل المنتج"
            width="1080"
            height="9720"
            loading="lazy"
            fetchPriority="low"
            decoding="async"
            style={{
              display: "block",
              width: "100%",
              height: "auto",
            }}
          />
        </Box>
      </Box>

      <Button
        onClick={goToForm}
        className={`mobile-cta ${showBtn ? "visible" : ""}`}
        startIcon={<ShoppingCart />}
      >
        اطلب الآن • الدفع عند الاستلام
      </Button>
    </Box>
  );
}
