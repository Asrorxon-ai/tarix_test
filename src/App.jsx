import { useEffect, useState } from "react";

const BOT_TOKEN = "9233233668:AAFbZHCekzAf_HnNeMEYVh8xn89zl4_wGug";
const CHAT_ID = "-1005775800552";

function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Bazadagi dublikat savollarni olib tashlash va har bir savolga noyob ichki kalit berish
function deduplicateQuestions(data) {
  if (!Array.isArray(data)) return [];
  const seenText = new Set();
  const seenId = new Set();
  const unique = [];

  data.forEach((item, index) => {
    if (!item || !item.question) return;
    const normalizedText = String(item.question).trim().toLowerCase();
    const rawId = item.id !== undefined && item.id !== null ? String(item.id).trim() : "";

    if (seenText.has(normalizedText)) return;
    if (rawId && seenId.has(rawId)) return;

    seenText.add(normalizedText);
    if (rawId) seenId.add(rawId);

    unique.push({
      ...item,
      id: rawId || `q_${index + 1}`,
    });
  });

  return unique;
}

function getCertificateTitle(percent) {
  if (percent >= 86) return "A+ (Oliy daraja — Milliy sertifikat)";
  if (percent >= 75) return "A daraja — Milliy sertifikat";
  if (percent >= 70) return "B+ daraja — Milliy sertifikat";
  if (percent >= 65) return "B daraja — Milliy sertifikat";
  if (percent >= 60) return "C+ daraja — Milliy sertifikat";
  if (percent >= 55) return "C daraja — Milliy sertifikat";
  return "Sertifikat darajasiga yetmadi";
}

export default function App() {
  const [studentName, setStudentName] = useState("");
  const [started, setStarted] = useState(false);

  const [allBank, setAllBank] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(150 * 60);
  const [submitted, setSubmitted] = useState(false);

  const [sendingTg, setSendingTg] = useState(false);
  const [tgStatus, setTgStatus] = useState("");

  useEffect(() => {
    fetch("/questions.json")
      .then((res) => res.json())
      .then((data) => {
        setAllBank(deduplicateQuestions(data));
      })
      .catch((err) => console.error("Bazani yuklashda xato:", err));
  }, []);

  const startExamWithRandom45 = () => {
    if (studentName.trim().length < 3) {
      alert("Iltimos, to'liq ism-familiyangizni kiriting!");
      return;
    }

    const cleanBank = deduplicateQuestions(allBank);
    const closedPool = cleanBank.filter((q) => q.type === "closed");
    const openPool = cleanBank.filter((q) => q.type === "open");

    const selectedClosed = shuffleArray(closedPool)
      .slice(0, 30)
      .map((q) => ({
        ...q,
        options: Array.isArray(q.options) ? shuffleArray(q.options) : [],
      }));

    const selectedOpen = shuffleArray(openPool).slice(0, 15);

    setQuestions([...selectedClosed, ...selectedOpen]);
    setCurrentIndex(0);
    setAnswers({});
    setTimeLeft(150 * 60);
    setSubmitted(false);
    setStarted(true);
  };

  useEffect(() => {
    if (!started || submitted || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          finishExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [started, submitted, timeLeft]);

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleClosedSelect = (qId, opt) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [qId]: opt }));
  };

  const handleOpenChange = (qId, val) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [qId]: val }));
  };

  const checkAnswer = (q, userRawVal) => {
    if (!userRawVal || !userRawVal.trim()) return false;

    if (q.type === "closed") {
      return userRawVal.trim() === String(q.answer || "").trim();
    } else {
      const val = userRawVal.trim();
      const isStrictLatinUpper = /^[A-Z0-9\s\-'ʻ’]+$/.test(val);
      if (!isStrictLatinUpper || val !== val.toUpperCase()) {
        return false;
      }
      const validAnswers = String(q.answer || "")
        .split("|")
        .map((a) => a.trim().toUpperCase());
      return validAnswers.includes(val);
    }
  };

  const sendResultsToTelegram = async ({
    answeredTotal,
    correctCount,
    wrongCount,
    total,
    percent,
    certTitle,
  }) => {
    setSendingTg(true);
    setTgStatus("⏳ Natija Telegram guruhga yuborilmoqda...");

    const reportText =
      `☕️ <b>BMBA TARIX — IMTIHON HISOBOTI</b>\n` +
      `👤 <b>Ism:</b> <b>${studentName}</b>\n` +
      `✍️ <b>Ishlangan savollar:</b> <b>${answeredTotal} / ${total}</b>\n` +
      `✅ <b>To'g'ri javoblar:</b> <b>${correctCount} / ${total}</b> (<b>${percent}%</b>)\n` +
      `❌ <b>Noto'g'ri javoblar:</b> <b>${wrongCount}</b>\n` +
      `🏅 <b>Daraja:</b> <b>${certTitle}</b>`;

    try {
      const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: CHAT_ID,
          text: reportText,
          parse_mode: "HTML",
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        throw new Error(data.description || "Telegram API xatosi");
      }
      setTgStatus("✅ Javoblaringiz Telegram guruhga yuborildi!");
    } catch (e) {
      setTgStatus(`❌ Telegramga yuborishda xatolik: ${e.message}`);
    } finally {
      setSendingTg(false);
    }
  };

  const finishExam = () => {
    if (submitted) return;
    setSubmitted(true);

    let answeredTotal = 0;
    let correctCount = 0;
    let wrongCount = 0;

    questions.forEach((q) => {
      const raw = (answers[q.id] || "").trim();
      if (raw !== "") {
        answeredTotal++;
        if (checkAnswer(q, raw)) {
          correctCount++;
        } else {
          wrongCount++;
        }
      }
    });

    const total = questions.length || 45;
    const percent = Math.round((correctCount / total) * 100);
    const certTitle = getCertificateTitle(percent);

    sendResultsToTelegram({
      answeredTotal,
      correctCount,
      wrongCount,
      total,
      percent,
      certTitle,
    });
  };

  if (!started) {
    return (
      <div
        className="animate__animated animate__zoomIn"
        style={{
          maxWidth: "490px",
          margin: "70px auto",
          padding: "32px",
          borderRadius: "20px",
          background: "var(--coffee-card)",
          border: "1.5px solid var(--coffee-border)",
          boxShadow: "0 18px 40px rgba(74, 50, 34, 0.14)",
        }}
      >
        <div
          style={{
            background: "linear-gradient(135deg, #6f4518 0%, #3b2314 100%)",
            color: "#fffaf5",
            padding: "22px",
            borderRadius: "14px",
            textAlign: "center",
            marginBottom: "22px",
          }}
        >
          <div style={{ fontSize: "28px", marginBottom: "6px" }}>☕</div>
          <h2 style={{ margin: "0 0 6px 0", fontSize: "21px" }}>TARIX — MILLIY SERTIFIKAT</h2>
          <small style={{ opacity: 0.9, fontSize: "13px" }}>
            BMBA standarti • 30 ta yopiq + 15 ta yozma (45 talik bilet)
          </small>
        </div>

        <label style={{ display: "block", marginBottom: "8px", fontWeight: "700", color: "var(--coffee-dark)" }}>
          Ism va familiyangizni kiriting:
        </label>
        <input
          type="text"
          placeholder="Masalan: Asrorxon Jo'raqo'ziyev"
          value={studentName}
          onChange={(e) => setStudentName(e.target.value)}
          style={{
            width: "100%",
            padding: "13px 15px",
            fontSize: "16px",
            borderRadius: "12px",
            border: "1.5px solid var(--coffee-border)",
            background: "#fdfaf7",
            color: "var(--coffee-dark)",
            marginBottom: "16px",
            outline: "none",
          }}
        />

        <div
          style={{
            background: "#f6ece1",
            border: "1px solid #d7c0aa",
            padding: "13px 15px",
            borderRadius: "12px",
            fontSize: "13px",
            color: "#582f0e",
            marginBottom: "22px",
            lineHeight: 1.55,
          }}
        >
          <strong>📌 Imtihon tartibi:</strong>
          <br />• Bazadagi <strong>{allBank.length} ta</strong> noyob savoldan sizga 45 ta savol tushadi (har biri faqat 1 marta).
          <br />• 31–45 yozma savollarni <strong>FAQAT KATTA BOSMA</strong> va lotin alifbosida yozing.
          <br />• Natijalar saytda emas, <strong>faqat Telegram guruhda</strong> ko‘rinadi.
        </div>

        <button
          className="coffee-btn"
          onClick={startExamWithRandom45}
          disabled={allBank.length === 0}
          style={{
            width: "100%",
            padding: "14px",
            fontSize: "16px",
            fontWeight: "700",
            borderRadius: "12px",
          }}
        >
          {allBank.length === 0 ? "Baza yuklanmoqda..." : "Imtihonni boshlash →"}
        </button>
      </div>
    );
  }

  if (submitted) {
    return (
      <div
        className="animate__animated animate__zoomIn"
        style={{
          maxWidth: "520px",
          margin: "90px auto",
          padding: "38px 28px",
          borderRadius: "22px",
          background: "linear-gradient(160deg, #fffdfb 0%, #f5e9dc 100%)",
          border: "2px solid var(--coffee-border)",
          boxShadow: "0 20px 45px rgba(59, 35, 20, 0.16)",
          textAlign: "center",
        }}
      >
        <div className="float-badge" style={{ fontSize: "46px", marginBottom: "12px" }}>
          ☕
        </div>

        <h1 style={{ margin: "0 0 12px 0", color: "var(--coffee-dark)", fontSize: "26px" }}>
          Testda qatnashganingiz uchun rahmat!
        </h1>

        <p style={{ margin: "0 0 20px 0", color: "var(--coffee-muted)", fontSize: "15px", lineHeight: 1.5 }}>
          Hurmatli <strong style={{ color: "var(--coffee-dark)" }}>{studentName}</strong>, natijangiz Telegram guruhga yuboriladi.
        </p>

        <div
          style={{
            background: "#fdf8f3",
            border: "1px solid var(--coffee-border)",
            borderRadius: "12px",
            padding: "13px 16px",
            marginBottom: "22px",
            fontSize: "14px",
            fontWeight: "700",
            color: sendingTg ? "#7f4f24" : "#3b2314",
          }}
        >
          {tgStatus}
        </div>

        <button
          className="coffee-btn"
          onClick={() => window.location.reload()}
          style={{
            width: "100%",
            padding: "13px",
            borderRadius: "12px",
            fontSize: "15px",
            fontWeight: "700",
          }}
        >
          Bosh sahifaga qaytish
        </button>
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const answeredCount = questions.filter((q) => (answers[q.id] || "").trim() !== "").length;

  return (
    <div
      className="animate__animated animate__fadeIn"
      style={{ maxWidth: "940px", margin: "24px auto", padding: "0 16px 48px 16px" }}
    >
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "18px 22px",
          background: "linear-gradient(135deg, #582f0e 0%, #3b2314 100%)",
          color: "#fffaf5",
          borderRadius: "16px",
          boxShadow: "0 10px 25px rgba(59, 35, 20, 0.18)",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "18px" }}>☕ TARIX — MILLIY SERTIFIKAT (BMBA)</h2>
          <small style={{ opacity: 0.9 }}>
            Nomzod: <strong>{studentName}</strong>
          </small>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <span
            style={{
              background: "rgba(255, 250, 245, 0.16)",
              padding: "7px 14px",
              borderRadius: "10px",
              fontSize: "14px",
              fontWeight: "600",
            }}
          >
            Belgilandi: {answeredCount} / {questions.length}
          </span>

          <div
            className="float-badge"
            style={{
              fontSize: "17px",
              fontWeight: "800",
              background: "#a44a20",
              color: "#fff",
              padding: "7px 14px",
              borderRadius: "10px",
              border: "1px solid rgba(255,255,255,0.25)",
            }}
          >
            ⏱ {formatTime(timeLeft)}
          </div>
        </div>
      </header>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "6px",
          margin: "18px 0",
          background: "var(--coffee-card)",
          padding: "14px",
          borderRadius: "14px",
          border: "1px solid var(--coffee-border)",
          boxShadow: "0 4px 14px rgba(74, 50, 34, 0.06)",
        }}
      >
        {questions.map((q, idx) => {
          const isAnswered = (answers[q.id] || "").trim() !== "";
          const isCurrent = idx === currentIndex;

          let bg = "#fdf8f3";
          let color = "#4a3222";
          let border = "1px solid #d7c0aa";

          if (isCurrent) {
            bg = "#582f0e";
            color = "#fffaf5";
            border = "2px solid #3b2314";
          } else if (isAnswered) {
            bg = "#e6ccb2";
            color = "#3b2314";
            border = "1px solid #b08968";
          }

          return (
            <button
              key={q.id}
              className="coffee-pill"
              onClick={() => setCurrentIndex(idx)}
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                border,
                background: bg,
                color,
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div
        key={currentQ.id}
        className="animate__animated animate__fadeInUp animate__faster"
        style={{
          border: "1.5px solid var(--coffee-border)",
          borderRadius: "18px",
          padding: "26px",
          background: "var(--coffee-card)",
          boxShadow: "0 10px 26px rgba(74, 50, 34, 0.08)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
            marginBottom: "14px",
            fontSize: "13px",
            color: "var(--coffee-muted)",
          }}
        >
          <span>
            <strong style={{ fontSize: "15px", color: "var(--coffee-dark)" }}>
              {currentIndex + 1}-savol
            </strong>{" "}
            - {currentQ.type === "closed" ? "Yopiq test (1–30)" : "Yozma savol (31–45)"}
          </span>

          <span
            style={{
              background: "#f2e6da",
              color: "#582f0e",
              border: "1px solid #d7c0aa",
              padding: "4px 12px",
              borderRadius: "20px",
              fontWeight: "600",
            }}
          >
            📚 {currentQ.topic}
          </span>
        </div>

        <h3 style={{ marginTop: 0, lineHeight: 1.55, color: "var(--coffee-dark)", fontSize: "18px" }}>
          {currentQ.question}
        </h3>

        {currentQ.type === "closed" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "11px", marginTop: "18px" }}>
            {currentQ.options.map((opt, i) => {
              const letter = ["A", "B", "C", "D"][i];
              const isSelected = answers[currentQ.id] === opt;

              return (
                <button
                  key={`${currentQ.id}_${i}`}
                  className={`coffee-option ${isSelected ? "selected" : ""}`}
                  onClick={() => handleClosedSelect(currentQ.id, opt)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "14px 16px",
                    borderRadius: "12px",
                    color: isSelected ? "#3b2314" : "var(--coffee-text)",
                    textAlign: "left",
                    fontSize: "15px",
                    fontWeight: isSelected ? "700" : "400",
                    cursor: "pointer",
                  }}
                >
                  <span
                    style={{
                      width: "28px",
                      height: "28px",
                      borderRadius: "50%",
                      background: isSelected ? "#582f0e" : "#f2e6da",
                      color: isSelected ? "#fffaf5" : "#582f0e",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: "800",
                      flexShrink: 0,
                    }}
                  >
                    {letter}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ marginTop: "18px" }}>
            <div
              style={{
                display: "inline-block",
                background: "#f8e5d8",
                color: "#582f0e",
                border: "1px solid #d9b89c",
                padding: "7px 12px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: "700",
                marginBottom: "10px",
              }}
            >
              ⚠️ Izoh: Faqat Katta Bosma va lotin alifbosida yozing (Masalan: ANQARA yoki 1370)
            </div>

            <input
              type="text"
              placeholder="JAVOBNI KATTA BOSMA HARFLARDA KIRITING..."
              value={answers[currentQ.id] || ""}
              onChange={(e) => handleOpenChange(currentQ.id, e.target.value)}
              style={{
                width: "100%",
                padding: "14px 16px",
                fontSize: "16px",
                fontWeight: "700",
                letterSpacing: "0.5px",
                borderRadius: "12px",
                border: "1.5px solid var(--coffee-border)",
                background: "#fdfaf7",
                color: "var(--coffee-dark)",
                outline: "none",
              }}
            />
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: "22px",
        }}
      >
        <button
          className="coffee-option"
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          disabled={currentIndex === 0}
          style={{
            padding: "11px 20px",
            borderRadius: "11px",
            fontWeight: "700",
            cursor: currentIndex === 0 ? "not-allowed" : "pointer",
            opacity: currentIndex === 0 ? 0.5 : 1,
          }}
        >
          ← Oldingi
        </button>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
          <button
            className="coffee-option"
            onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
            disabled={currentIndex === questions.length - 1}
            style={{
              padding: "11px 20px",
              borderRadius: "11px",
              fontWeight: "700",
              cursor: currentIndex === questions.length - 1 ? "not-allowed" : "pointer",
              opacity: currentIndex === questions.length - 1 ? 0.5 : 1,
            }}
          >
            Keyingi →
          </button>

          <button
            className="coffee-btn"
            onClick={() => {
              if (window.confirm("Imtihonni yakunlab, javoblarni Telegram guruhga yuborishni tasdiqlaysizmi?")) {
                finishExam();
              }
            }}
            style={{
              padding: "11px 22px",
              borderRadius: "11px",
              fontWeight: "700",
            }}
          >
            Yakunlash va Telegramga yuborish 📤
          </button>
        </div>
      </div>
    </div>
  );
}