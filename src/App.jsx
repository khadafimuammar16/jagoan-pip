
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "./lib/supabase";
import "./App.css";

const TOTAL_PAGES = 5;
const QUESTIONS_PER_PAGE = 4;
const TOTAL_QUESTIONS = TOTAL_PAGES * QUESTIONS_PER_PAGE;

function getErrorMessage(error, fallback) {
  return error?.message || fallback;
}

function App() {
  // =========================
  // STATE
  // =========================

  const [screen, setScreen] = useState("login");

  const [name, setName] = useState("");
  const [nim, setNim] = useState("");

  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  const [student, setStudent] = useState(null);

  const [quizData, setQuizData] = useState([]);
  const [attemptId, setAttemptId] = useState(null);
  const [deadlineAt, setDeadlineAt] = useState(null);
  const [timeLeft, setTimeLeft] = useState(null);
  const submittingRef = useRef(false);
  const autoSubmitFailedRef = useRef(false);

  const [page, setPage] = useState(0);
  const [answers, setAnswers] = useState({});
  const [answerFeedback, setAnswerFeedback] = useState({});

  const [stickerOpen, setStickerOpen] = useState(false);
  const [finalResult, setFinalResult] = useState(null);

  const [adminSummary, setAdminSummary] = useState(null);

  const [loading, setLoading] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState(
    "Menghubungkan ke Supabase..."
  );

  // =========================
  // CONNECTION CHECK
  // =========================

  useEffect(() => {
    async function checkConnection() {
      const { error } = await supabase.auth.getSession();

      if (error) {
        setConnectionStatus("Koneksi gagal.");
      } else {
        setConnectionStatus("Terhubung ke Supabase.");
      }
    }

    checkConnection();
  }, []);

  // =========================
  // CURRENT QUIZ DATA
  // =========================

  const currentQuiz = quizData[page] || {
    title: "",
    description: "",
    questions: [],
  };

  const currentAnswers = answers[page] || {};
  const currentFeedback = answerFeedback[page] || {};

  const answeredCount = Object.keys(currentAnswers).length;

  const pagePerfect =
    answeredCount === QUESTIONS_PER_PAGE &&
    currentQuiz.questions.length === QUESTIONS_PER_PAGE &&
    currentQuiz.questions.every(
      (_, index) => currentFeedback[index]?.isCorrect === true
    );

  // =========================
  // STUDENT LOGIN AND START QUIZ
  // =========================

  async function startQuiz(event) {
    event.preventDefault();

    const cleanName = name.trim();
    const cleanNim = nim.trim();

    if (!cleanName || !cleanNim) {
      window.alert("Nama dan NIM wajib diisi.");
      return;
    }

    if (!/^[A-Za-z0-9]+$/.test(cleanNim)) {
      window.alert("NIM hanya boleh berisi huruf dan angka.");
      return;
    }

    setLoading(true);

    try {
      // 1. Pastikan mahasiswa memiliki sesi autentikasi.
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!sessionData.session) {
        const { error: authError } =
          await supabase.auth.signInAnonymously();

        if (authError) throw authError;
      }

      // 2. Login mahasiswa ke backend.
      const { data: loginData, error: loginError } =
        await supabase.functions.invoke("pip-quiz-api", {
          body: {
            action: "student.login",
            full_name: cleanName,
            nim: cleanNim,
          },
        });

      if (loginError) throw loginError;

      if (!loginData?.success || !loginData?.student) {
        throw new Error(loginData?.message || "Login mahasiswa gagal.");
      }

      const studentData = {
        id: loginData.student.id,
        name: loginData.student.full_name,
        nim: loginData.student.nim,
      };

      setStudent(studentData);

      // 3. Mulai atau lanjutkan percobaan kuis.
      const { data: startData, error: startError } =
        await supabase.functions.invoke("pip-quiz-api", {
          body: {
            action: "quiz.start",
          },
        });

      if (startError) throw startError;

      if (!startData?.success || !startData?.attempt?.id) {
        throw new Error(startData?.message || "Gagal memulai kuis.");
      }

      const currentAttemptId = startData.attempt.id;

      setAttemptId(currentAttemptId);

      // 4. Ambil soal dari backend.
      const { data: questionData, error: questionError } =
        await supabase.functions.invoke("pip-quiz-api", {
          body: {
            action: "quiz.questions",
            attempt_id: currentAttemptId,
          },
        });

      if (questionError) throw questionError;

      if (!questionData?.success || !Array.isArray(questionData.questions)) {
        throw new Error(questionData?.message || "Gagal mengambil soal.");
      }

      if (questionData.questions.length !== TOTAL_QUESTIONS) {
        throw new Error("Jumlah soal harus tepat 20.");
      }

      // 5. Kelompokkan 20 soal menjadi 5 halaman.
      const groupedQuestions = Array.from(
        { length: TOTAL_PAGES },
        (_, index) => {
          const pageNumber = index + 1;

          const questions = questionData.questions
            .filter((question) => question.page_number === pageNumber)
            .sort(
              (a, b) => a.question_number - b.question_number
            )
            .map((question) => {
              const optionEntries = Object.entries(
                question.options || {}
              ).sort(([a], [b]) => a.localeCompare(b));

              return {
                id: question.id,
                question: question.question_text,
                options: optionEntries.map(([key, value]) => ({
                  key,
                  text:
                    typeof value === "string"
                      ? value
                      : value?.text ?? value?.label ?? String(value),
                })),
              };
            });

          return {
            title: `Soal Nomor ${pageNumber}`,
            description: `Halaman ${pageNumber} dari ${TOTAL_PAGES}`,
            questions,
          };
        }
      );

      if (
        groupedQuestions.some(
          (section) => section.questions.length !== QUESTIONS_PER_PAGE
        )
      ) {
        throw new Error("Setiap halaman harus memiliki 4 soal.");
      }

      // 6. Simpan data kuis ke state.
      setQuizData(groupedQuestions);
      setDeadlineAt(questionData.deadline_at);
      submittingRef.current = false;
      autoSubmitFailedRef.current = false;
      setTimeLeft(null);

      setPage(0);
      setAnswers({});
      setAnswerFeedback({});
      setStickerOpen(false);
      setFinalResult(null);

      setScreen("quiz");
    } catch (error) {
      console.error("Gagal memulai kuis:", error);

      window.alert(
        getErrorMessage(error, "Terjadi kesalahan saat memulai kuis.")
      );
    } finally {
      setLoading(false);
    }
  }

  // =========================
  // SAVE STUDENT ANSWER
  // =========================

  async function selectAnswer(questionIndex, optionIndex) {
    if (
      Object.prototype.hasOwnProperty.call(
        currentAnswers,
        questionIndex
      )
    ) {
      return;
    }

    const question = currentQuiz.questions[questionIndex];
    const selectedOption = question?.options?.[optionIndex];

    if (!question || !selectedOption) return;

    try {
      const { data, error } = await supabase.functions.invoke(
        "pip-quiz-api",
        {
          body: {
            action: "quiz.answer",
            attempt_id: attemptId,
            question_id: question.id,
            selected_option: selectedOption.key,
          },
        }
      );

      if (error) throw error;

      if (!data?.success) {
        throw new Error(data?.message || "Gagal menyimpan jawaban.");
      }

      // Simpan pilihan mahasiswa.
      setAnswers((previous) => ({
        ...previous,
        [page]: {
          ...(previous[page] || {}),
          [questionIndex]: optionIndex,
        },
      }));

      // Simpan hasil pemeriksaan dari backend.
      setAnswerFeedback((previous) => ({
        ...previous,
        [page]: {
          ...(previous[page] || {}),
          [questionIndex]: {
            isCorrect: data.is_correct === true,
            explanation: data.explanation || "",
          },
        },
      }));
    } catch (error) {
      console.error("Gagal menyimpan jawaban:", error);

      window.alert(
        getErrorMessage(error, "Jawaban gagal disimpan. Silakan coba lagi.")
      );
    }
  }

  // =========================
  // FINISH QUIZ
  // =========================

  async function finishQuiz({ automatic = false } = {}) {
    if (!attemptId || loading || submittingRef.current) return;

    submittingRef.current = true;
    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke(
        "pip-quiz-api",
        {
          body: {
            action: "quiz.submit",
            attempt_id: attemptId,
          },
        }
      );

      if (error) throw error;

      if (!data?.success || !data?.result) {
        throw new Error(data?.message || "Gagal mengumpulkan kuis.");
      }

      const result = {
        name: student?.name || "",
        nim: student?.nim || "",
        score: data.result.score,
        correct: data.result.correct_count,
        totalQuestions: data.result.total_questions,
        status: data.result.status,
      };

      setFinalResult(result);
      setStickerOpen(false);
      setScreen("result");
    } catch (error) {
      console.error("Gagal menyelesaikan kuis:", error);
      submittingRef.current = false;
      if (automatic) autoSubmitFailedRef.current = true;

      window.alert(
        getErrorMessage(error, "Gagal mengumpulkan kuis.")
      );
    } finally {
      setLoading(false);
    }
  }

  // =========================
  // COUNTDOWN TIMER (18 MENIT, BERDASARKAN DEADLINE BACKEND)
  // =========================

  useEffect(() => {
    if (screen !== "quiz" || !deadlineAt) {
      setTimeLeft(null);
      return;
    }

    function updateCountdown() {
      const deadline = new Date(deadlineAt).getTime();

      if (!Number.isFinite(deadline)) {
        console.error("Format deadline_at dari backend tidak valid:", deadlineAt);
        return;
      }

      const remaining = Math.max(
        0,
        Math.ceil((deadline - Date.now()) / 1000)
      );

      setTimeLeft(remaining);

      // Kumpulkan kuis otomatis saat waktu habis.
      // Jika proses lain sedang loading, interval akan mencoba lagi.
      if (
        remaining === 0 &&
        !loading &&
        !submittingRef.current &&
        !autoSubmitFailedRef.current
      ) {
        finishQuiz({ automatic: true });
      }
    }

    updateCountdown();
    const timerId = window.setInterval(updateCountdown, 1000);

    return () => window.clearInterval(timerId);
  }, [screen, deadlineAt, loading, attemptId]);

  const formattedTime =
    timeLeft === null
      ? "18:00"
      : `${String(Math.floor(timeLeft / 60)).padStart(2, "0")}:${String(
          timeLeft % 60
        ).padStart(2, "0")}`;

  // =========================
  // PAGE NAVIGATION
  // =========================

  function moveForward() {
    if (page < quizData.length - 1) {
      setPage((value) => value + 1);
    } else {
      finishQuiz();
    }
  }

  function nextPage() {
    if (answeredCount !== QUESTIONS_PER_PAGE || loading) return;

    if (pagePerfect) {
      setStickerOpen(true);
    } else {
      moveForward();
    }
  }

  // =========================
  // ADMIN LOGIN
  // =========================

  async function loginAdmin(event) {
    event.preventDefault();

    if (!adminEmail.trim() || !adminPassword) {
      window.alert("Email dan password admin wajib diisi.");
      return;
    }

    setLoading(true);

    try {
      // Login menggunakan akun Supabase Auth.
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: adminEmail.trim(),
          password: adminPassword,
        });

      if (loginError) throw loginError;

      // Backend memeriksa role admin_profiles.
      const { data, error } = await supabase.functions.invoke(
        "pip-quiz-api",
        {
          body: {
            action: "admin.summary",
          },
        }
      );

      if (error) throw error;

      if (!data?.success || !data?.summary) {
        throw new Error(data?.message || "Gagal mengambil data admin.");
      }

      setAdminSummary(data.summary);
      setScreen("admin");
    } catch (error) {
      console.error("Login admin gagal:", error);

      await supabase.auth.signOut();

      window.alert(
        getErrorMessage(
          error,
          "Login admin gagal. Periksa akun dan hak akses."
        )
      );
    } finally {
      setLoading(false);
    }
  }

  // =========================
  // ADMIN LOGOUT
  // =========================

  async function logoutAdmin() {
    await supabase.auth.signOut();

    setAdminEmail("");
    setAdminPassword("");
    setAdminSummary(null);
    setScreen("login");
  }

  // =========================
  // RENDER
  // =========================

  return (
    <main className="app-shell">

      <div
        style={{
          padding: "10px",
          textAlign: "center",
          background: "#fff3cd",
          color: "#333",
        }}
      >
        Status Database: {connectionStatus}
      </div>

      <AnimatePresence mode="wait">

        {/* ================= LOGIN MAHASISWA ================= */}

        {screen === "login" && (
          <motion.section
            key="login"
            className="login-layout"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <div className="login-illustration">
              <div className="floating-icon">🧪</div>
              <div className="floating-icon second">💧</div>

              <div className="illustration-content">
                <span className="eyebrow">
                  SEKOLAH VOKASI IPB UNIVERSITY • ESJEEMPE
                </span>

                <h1>
                  SIAPPP
                  <br />
                  <span>MENJADI JAGOANNN!</span>
                </h1>

                <p>Latihan sebelum menghadap Bu Witri.</p>

                <div className="mini-stats">
                  <div>
                    <strong>20</strong>
                    <small>Soal</small>
                  </div>

                  <div>
                    <strong>05</strong>
                    <small>Halaman</small>
                  </div>

                  <div>
                    <strong>100</strong>
                    <small>Poin</small>
                  </div>
                </div>
              </div>

              <div className="lab-decoration">
                ✦ &nbsp; 🧫 &nbsp; ✦
              </div>
            </div>

            <div className="login-panel">
              <div className="brand">🔬 PIP QUIZ</div>

              <form className="login-form" onSubmit={startQuiz}>
                <span className="eyebrow">STUDENT ACCESS</span>

                <h2>Halooo, Fooddiess!</h2>

                <p>Masukkan identitasmu untuk memulai kuis.</p>

                <label htmlFor="student-name">Nama lengkap</label>

                <input
                  id="student-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Contoh Muammar Khadafi"
                  autoComplete="name"
                  disabled={loading}
                  required
                />

                <label htmlFor="student-nim">
                  Nomor Induk Mahasiswa
                </label>

                <input
                  id="student-nim"
                  value={nim}
                  onChange={(event) => setNim(event.target.value)}
                  placeholder="Contoh J040526...."
                  inputMode="numeric"
                  autoComplete="off"
                  disabled={loading}
                  required
                />

                <button
                  className="primary-btn"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Memproses..." : "Mulai Kuis →"}
                </button>

                <div className="admin-entry">
                  <span>Administrator?</span>

                  <button
                    type="button"
                    onClick={() => setScreen("admin-login")}
                  >
                    Masuk sebagai Admin
                  </button>
                </div>
              </form>

              <small className="copyright">
                Pengenalan Industri Pangan • 2026
              </small>
            </div>
          </motion.section>
        )}

        {/* ================= LOGIN ADMIN ================= */}

        {screen === "admin-login" && (
          <motion.form
            key="admin-login"
            className="center-card"
            onSubmit={loginAdmin}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <div className="brand">🔬 PIP QUIZ</div>

            <h2>Admin Dashboard</h2>

            <p>Masuk menggunakan akun administrator.</p>

            <label htmlFor="admin-email">Email admin</label>

            <input
              id="admin-email"
              type="email"
              value={adminEmail}
              onChange={(event) => setAdminEmail(event.target.value)}
              placeholder="Email administrator"
              autoComplete="username"
              required
            />

            <label htmlFor="admin-password">Password</label>

            <input
              id="admin-password"
              type="password"
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              placeholder="Password admin"
              autoComplete="current-password"
              required
            />

            <button
              className="primary-btn"
              type="submit"
              disabled={loading}
            >
              {loading ? "Memeriksa..." : "Login Admin →"}
            </button>

            <button
              className="text-btn"
              type="button"
              onClick={() => setScreen("login")}
            >
              ← Kembali ke login
            </button>
          </motion.form>
        )}

        {/* ================= HALAMAN KUIS ================= */}

        {screen === "quiz" && (
          <motion.section
            key={`quiz-${page}`}
            className="quiz-layout"
            initial={{ opacity: 0, x: 25 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -25 }}
          >
            <header className="quiz-header">
              <div className="brand">🔬 PIP QUIZ</div>

              <div className="student-chip">
                👤 {student?.name}
              </div>
            </header>

            <div className="quiz-main">
              <div className="quiz-top">
                <span className="eyebrow">DILUTION CHALLENGE</span>

                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <span
                    aria-live="off"
                    style={{
                      padding: "8px 14px",
                      borderRadius: "999px",
                      fontWeight: 800,
                      fontVariantNumeric: "tabular-nums",
                      color: timeLeft !== null && timeLeft <= 60 ? "#b42318" : "#245b48",
                      background: timeLeft !== null && timeLeft <= 60 ? "#fee4e2" : "#e7f5ed",
                      border: "1px solid currentColor",
                    }}
                  >
                    ⏱ {formattedTime}
                  </span>
                  <span className="page-number">
                    PAGE {page + 1} / {TOTAL_PAGES}
                  </span>
                </div>
              </div>

              <div className="progress-track">
                <motion.div
                  className="progress-fill"
                  animate={{
                    width: `${((page + 1) / TOTAL_PAGES) * 100}%`,
                  }}
                />
              </div>

              <div className="quiz-heading">
                <div>
                  <h1>{currentQuiz.title}</h1>
                  <p>{currentQuiz.description}</p>
                </div>

                <div className="flask-icon">🧪</div>
              </div>

              <div className="question-meta">
                <strong>
                  Question {page * QUESTIONS_PER_PAGE + 1}–
                  {(page + 1) * QUESTIONS_PER_PAGE}
                </strong>

                <span>
                  {answeredCount}/{QUESTIONS_PER_PAGE} terjawab
                </span>
              </div>

              <div className="questions-list">
                {currentQuiz.questions.map((question, index) => {
                  const selected = currentAnswers[index];

                  const hasAnswered =
                    Object.prototype.hasOwnProperty.call(
                      currentAnswers,
                      index
                    );

                  const feedback = currentFeedback[index];

                  const isCorrect = feedback?.isCorrect === true;

                  return (
                    <article
                      className="question-card"
                      key={question.id}
                    >
                      <div className="question-title">
                        <span className="question-number">
                          {page * QUESTIONS_PER_PAGE + index + 1}
                        </span>

                        <h3>{question.question}</h3>
                      </div>

                      <div className="options-list">
                        {question.options.map((option, optionIndex) => (
                          <button
                            key={option.key}
                            type="button"
                            disabled={hasAnswered}
                            onClick={() =>
                              selectAnswer(index, optionIndex)
                            }
                            className={`option ${
                              hasAnswered && selected === optionIndex
                                ? isCorrect
                                  ? "correct"
                                  : "incorrect"
                                : ""
                            }`}
                          >
                            <span className="option-letter">
                              {option.key}
                            </span>

                            <span>{option.text}</span>

                            {hasAnswered &&
                              selected === optionIndex && (
                                <span className="option-result">
                                  {isCorrect ? "✓" : "✕"}
                                </span>
                              )}
                          </button>
                        ))}
                      </div>

                      {/* Pembahasan hanya muncul jika jawaban salah. */}
                      {hasAnswered && feedback && !isCorrect && (
                        <motion.div
                          className="explanation wrong"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                        >
                          ✕ Belum tepat. {feedback.explanation}
                        </motion.div>
                      )}
                    </article>
                  );
                })}
              </div>

              <div className="quiz-footer">
                <span>
                  {answeredCount === QUESTIONS_PER_PAGE
                    ? "Semua soal telah dijawab!"
                    : `Masih ada ${
                        QUESTIONS_PER_PAGE - answeredCount
                      } soal tersisa.`}
                </span>

                <button
                  className="primary-btn next-btn"
                  type="button"
                  disabled={
                    answeredCount !== QUESTIONS_PER_PAGE || loading
                  }
                  onClick={nextPage}
                >
                  {loading
                    ? "Memproses..."
                    : page === TOTAL_PAGES - 1
                      ? "Selesaikan Kuis"
                      : "Halaman Berikutnya →"}
                </button>
              </div>
            </div>
          </motion.section>
        )}

        {/* ================= HASIL KUIS ================= */}

        {screen === "result" && finalResult && (
          <motion.section
            key="result"
            className="center-card result-card"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <div className="result-emoji">🏆</div>

            <span className="eyebrow">QUIZ COMPLETED</span>

            <h1>Kuis Selesai!</h1>

            <p>
              Terima kasih, {finalResult.name}. Berikut hasil belajarmu.
            </p>

            <div className="score-circle">
              <strong>{finalResult.score}</strong>
              <span>/ 100</span>
            </div>

            <div className="result-stats">
              <div>
                <strong>
                  {finalResult.correct}/{finalResult.totalQuestions}
                </strong>
                <small>Jawaban benar</small>
              </div>

              <div>
                <strong>
                  {finalResult.totalQuestions - finalResult.correct}/
                  {finalResult.totalQuestions}
                </strong>
                <small>Jawaban salah</small>
              </div>
            </div>

            <p className="result-message">
              {finalResult.score >= 80
                ? "Luar biasa! Pemahamanmu sudah sangat baik! 🌟"
                : finalResult.score >= 60
                  ? "Bagus! Terus tingkatkan pemahamanmu! 💙"
                  : "Tetap semangat! Pelajari kembali materi pengenceran. 🌱"}
            </p>

            <button
              className="primary-btn"
              onClick={async () => {
                await supabase.auth.signOut();

                setStudent(null);
                setName("");
                setNim("");
                setQuizData([]);
                setAttemptId(null);
                setDeadlineAt(null);
                setAnswers({});
                setAnswerFeedback({});
                setFinalResult(null);
                setPage(0);
                setScreen("login");
              }}
            >
              Kembali ke Beranda
            </button>
          </motion.section>
        )}

        {/* ================= ADMIN DASHBOARD ================= */}

        {screen === "admin" && (
          <motion.section
            key="admin"
            className="admin-layout"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <header className="admin-header">
              <div className="brand">
                🔬 PIP QUIZ <span>ADMIN</span>
              </div>

              <button className="logout-btn" onClick={logoutAdmin}>
                Keluar ↗
              </button>
            </header>

            <div className="admin-main">
              <span className="eyebrow">OVERVIEW</span>

              <h1>Dashboard Administrator</h1>

              <p>Pantau ringkasan aktivitas kuis mahasiswa.</p>

              <div className="stats-grid">
                <div className="stat-card">
                  <span>👥</span>
                  <small>Total mahasiswa</small>
                  <strong>
                    {adminSummary?.total_students ?? 0}
                  </strong>
                </div>

                <div className="stat-card">
                  <span>📝</span>
                  <small>Total percobaan</small>
                  <strong>
                    {adminSummary?.total_attempts ?? 0}
                  </strong>
                </div>

                <div className="stat-card">
                  <span>✅</span>
                  <small>Kuis selesai</small>
                  <strong>
                    {adminSummary?.completed_attempts ?? 0}
                  </strong>
                </div>
              </div>

              <div className="dashboard-card">
                <h3>Informasi dashboard</h3>

                <p>
                  Ringkasan ini diambil langsung dari Supabase melalui
                  endpoint admin.summary.
                </p>

                <p>
                  Daftar hasil mahasiswa, distribusi nilai, dan ekspor CSV
                  belum tersedia karena endpoint tersebut belum disediakan
                  oleh backend.
                </p>
              </div>
            </div>
          </motion.section>
        )}

      </AnimatePresence>

      {/* ================= STICKER POPUP ================= */}

      <AnimatePresence>
        {stickerOpen && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="sticker-modal"
              initial={{
                opacity: 0,
                scale: 0.5,
                y: 40,
                rotate: -8,
              }}
              animate={{
                opacity: 1,
                scale: 1,
                y: 0,
                rotate: 0,
              }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{
                type: "spring",
                stiffness: 220,
                damping: 16,
              }}
            >
              <div className="confetti">✨ 🎉 ✨</div>

              <div className="sticker-image">
                <img
                  src={`/stickers/perfect-${page + 1}.png`}
                  alt={`Stiker halaman ${page + 1}`}
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />

                <span>🏆</span>
              </div>

              <span className="eyebrow">
                ACHIEVEMENT UNLOCKED
              </span>

              <h2>PERFECT PAGE!</h2>

              <p>
                Hebat! Kamu berhasil menjawab 4 dari 4 soal dengan benar!
              </p>

              <div className="achievement-badge">
                ⭐ STICKER {page + 1} / {TOTAL_PAGES}
              </div>

              <button
                className="primary-btn"
                type="button"
                onClick={() => {
                  setStickerOpen(false);
                  moveForward();
                }}
              >
                Lanjutkan Petualangan →
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="app-footer">
        Made for learning with 💙 • Pengenalan Industri Pangan
      </footer>
    </main>
  );
}

export default App;