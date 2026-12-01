import { useRef, useState } from "react";
import "./App.css";

const planFields = [
  { name: "medicineOrEquipment", label: "Medicine or equipment", placeholder: "Enter the name exactly as shown" },
  { name: "bodyArea", label: "Body area", placeholder: "Enter the area exactly as shown" },
  { name: "side", label: "Side", placeholder: "Enter the side if it is specified" },
  { name: "frequency", label: "Frequency", placeholder: "Enter the frequency if it is specified" },
  { name: "duration", label: "Duration", placeholder: "Enter the duration if it is specified" },
  { name: "instructions", label: "Instructions", placeholder: "Copy the instructions from the approved plan", multiline: true },
  { name: "restrictions", label: "Restrictions", placeholder: "Enter restrictions if they are specified", multiline: true },
];

const mockGelSteps = [
  "Replace this placeholder with an approved mock instruction.",
  "Replace this placeholder with the next approved mock instruction.",
  "Replace this placeholder with another approved mock instruction.",
];

const allowedExtensions = ["pdf", "png", "jpg", "jpeg"];

const defaultProfile = {
  name: "Harshini",
  workspace: "Personal workspace",
};

function readSavedProfile() {
  try {
    const savedProfile = window.localStorage.getItem("mycare-profile");

    if (savedProfile) {
      return { ...defaultProfile, ...JSON.parse(savedProfile) };
    }
  } catch {
    // If browser storage is unavailable, use the default profile.
  }

  return defaultProfile;
}

function App() {
  const fileInputRef = useRef(null);

  const [page, setPage] = useState("overview");
  const [selectedFile, setSelectedFile] = useState("");
  const [fileError, setFileError] = useState("");
  const [draft, setDraft] = useState({});
  const [sourceChecked, setSourceChecked] = useState(false);
  const [planConfirmed, setPlanConfirmed] = useState(false);
  const [gelSession, setGelSession] = useState(null);
  const [sessionHistory, setSessionHistory] = useState([]);
  const [historyStatus, setHistoryStatus] = useState("empty");
  const [latestSummary, setLatestSummary] = useState(null);
  const [featurePreview, setFeaturePreview] = useState("");
  const [profile, setProfile] = useState(readSavedProfile);
  const [profileDraft, setProfileDraft] = useState(readSavedProfile);
  const [profileMessage, setProfileMessage] = useState("");

  const allFieldsFilled = planFields.every((field) =>
    draft[field.name]?.trim()
  );
  const canConfirm = allFieldsFilled && sourceChecked;

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) {
      event.target.value = "";
      return;
    }

    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      setFileError("This file type isn’t supported. Choose a PDF, PNG, or JPG file.");
      event.target.value = "";
      return;
    }

    setFileError("");
    setSelectedFile(file.name);
    setDraft({});
    setSourceChecked(false);
    setPlanConfirmed(false);
    setPage("review");
    event.target.value = "";
  }

  function handleFieldChange(event) {
    const { name, value } = event.target;

    setDraft((currentDraft) => ({
      ...currentDraft,
      [name]: value,
    }));

    setSourceChecked(false);
    setPlanConfirmed(false);
  }

  function openTreatmentPlan() {
    if (selectedFile) {
      setPage("review");
    } else {
      openFilePicker();
    }
  }

  function handleConfirmPlan() {
    if (canConfirm) {
      setPlanConfirmed(true);
    }
  }

  function openGelPage() {
    if (
      gelSession?.status === "completed" ||
      gelSession?.status === "interrupted"
    ) {
      setGelSession(null);
    }

    setPage("gel");
  }

  function openFeature(feature) {
    setFeaturePreview("");
    setPage(feature);
  }

  function openHistory() {
    setHistoryStatus(sessionHistory.length > 0 ? "loaded" : "empty");
    setPage("history");
  }

  function retryHistoryPreview() {
    setHistoryStatus("loading");

    window.setTimeout(() => {
      setHistoryStatus(sessionHistory.length > 0 ? "loaded" : "empty");
    }, 900);
  }

  function startGelDemo() {
    setGelSession({
      status: "active",
      currentStep: 0,
      completedSteps: 0,
      pauseCount: 0,
      uncertaintyObserved: false,
    });

    setPage("gel");
  }

  function pauseGelDemo() {
    setGelSession((current) => ({
      ...current,
      status: "paused",
      pauseCount: current.pauseCount + 1,
    }));
  }

  function resumeGelDemo() {
    setGelSession((current) => ({
      ...current,
      status: "active",
    }));
  }

  function pauseForUncertainty() {
    setGelSession((current) => ({
      ...current,
      status: "paused",
      pauseCount: current.pauseCount + 1,
      uncertaintyObserved: true,
    }));
  }

  function markStepComplete() {
    setGelSession((current) => {
      const completedSteps = current.completedSteps + 1;
      const isLastStep = completedSteps >= mockGelSteps.length;

      return {
        ...current,
        completedSteps,
        currentStep: isLastStep
          ? current.currentStep
          : current.currentStep + 1,
        status: isLastStep ? "ready-to-finish" : "active",
      };
    });
  }

  function endGelDemo(outcome) {
    if (!gelSession) {
      return;
    }

    const summary = {
      id: Date.now(),
      date: new Date().toLocaleString(),
      outcome,
      completedSteps: gelSession.completedSteps,
      totalSteps: mockGelSteps.length,
      pauseCount: gelSession.pauseCount,
      uncertaintyObserved: gelSession.uncertaintyObserved,
      completionSource:
        outcome === "completed" ? "User-confirmed" : "Not completed",
    };

    setGelSession((current) => ({
      ...current,
      status: outcome,
      summary,
    }));
    setLatestSummary(summary);
    setSessionHistory((current) => [summary, ...current]);
    setHistoryStatus("loaded");
    setPage("gel-summary");
  }

  function openProfile() {
    setProfileDraft({ ...profile });
    setProfileMessage("");
    setPage("profile");
  }

  function handleProfileChange(event) {
    const { name, value } = event.target;

    setProfileDraft((current) => ({
      ...current,
      [name]: value,
    }));
    setProfileMessage("");
  }

  function saveProfile(event) {
    event.preventDefault();

    const updatedProfile = {
      name: profileDraft.name.trim(),
      workspace: profileDraft.workspace.trim(),
    };

    if (!updatedProfile.name || !updatedProfile.workspace) {
      setProfileMessage("Please fill in both fields before saving.");
      return;
    }

    setProfile(updatedProfile);
    setProfileDraft(updatedProfile);
    setProfileMessage("Your profile has been saved on this device.");

    try {
      window.localStorage.setItem(
        "mycare-profile",
        JSON.stringify(updatedProfile)
      );
    } catch {
      setProfileMessage("Profile updated for this visit, but browser saving is unavailable.");
    }
  }

  function cancelProfileEdit() {
    setProfileDraft({ ...profile });
    setProfileMessage("");
    setPage("overview");
  }

  const pageTitle = {
    review: "Treatment plan",
    history: "Session history",
    gel: "Gel guidance",
    "gel-summary": "Gel guidance",
    movement: "Movement",
    brace: "Brace guidance",
    profile: "Profile",
  }[page] || "Overview";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#overview"
          onClick={(event) => {
            event.preventDefault();
            setPage("overview");
          }}
          aria-label="MyCare home"
        >
          <span className="brand-mark">+</span>
          <span>MyCare</span>
        </a>

        <div className="nav-label">WORKSPACE</div>

        <nav className="navigation" aria-label="Main navigation">
          <NavButton active={page === "overview"} onClick={() => setPage("overview")}>
            <span className="nav-icon">⌂</span>
            Overview
          </NavButton>

          <NavButton active={page === "review"} onClick={openTreatmentPlan}>
            <span className="nav-icon">▤</span>
            Treatment plan
          </NavButton>

          <NavButton
            active={page === "gel" || page === "gel-summary"}
            disabled={!planConfirmed}
            onClick={openGelPage}
          >
            <span className="nav-icon">✳</span>
            Gel guidance
          </NavButton>

          <NavButton
            active={page === "movement"}
            disabled={!planConfirmed}
            onClick={() => openFeature("movement")}
          >
            <span className="nav-icon">↗</span>
            Movement
          </NavButton>

          <NavButton
            active={page === "brace"}
            disabled={!planConfirmed}
            onClick={() => openFeature("brace")}
          >
            <span className="nav-icon">◇</span>
            Brace guidance
          </NavButton>

          <NavButton active={page === "history"} onClick={openHistory}>
            <span className="nav-icon">◷</span>
            Session history
          </NavButton>
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-note">
            <span className="privacy-icon">✳</span>
            <div>
              <strong>Your care, your control</strong>
              <p>Your plan stays yours. You choose what to add.</p>
            </div>
          </div>

          <button
            className="profile"
            type="button"
            onClick={openProfile}
            aria-label="Open profile management"
          >
            <span className="avatar">
              {(profile.name.trim()[0] || "H").toUpperCase()}
            </span>
            <span className="profile-details">
              <strong>{profile.name}</strong>
              <span>{profile.workspace}</span>
            </span>
            <span className="profile-menu" aria-hidden="true">•••</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <input
          ref={fileInputRef}
          hidden
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          onChange={handleFileChange}
        />

        <header className="topbar">
          <span className="breadcrumb">
            Workspace <span>/</span> {pageTitle}
          </span>

          <button className="help-button" type="button">
            Help <span>↗</span>
          </button>
        </header>

        {page === "overview" && (
          <OverviewPage
            selectedFile={selectedFile}
            fileError={fileError}
            onChooseFile={openFilePicker}
            onOpenPlan={() => setPage("review")}
            onOpenHistory={openHistory}
          />
        )}

        {page === "review" && (
          <PlanReviewPage
            selectedFile={selectedFile}
            fileError={fileError}
            draft={draft}
            sourceChecked={sourceChecked}
            planConfirmed={planConfirmed}
            canConfirm={canConfirm}
            onChange={handleFieldChange}
            onSourceCheck={(event) => {
              setSourceChecked(event.target.checked);
              setPlanConfirmed(false);
            }}
            onConfirm={handleConfirmPlan}
            onBack={() => setPage("overview")}
            onChooseAnotherFile={openFilePicker}
            onOpenGel={openGelPage}
          />
        )}

        {page === "gel" && (
          <GelGuidePage
            session={gelSession}
            onBack={() => setPage("overview")}
            onStart={startGelDemo}
            onPause={pauseGelDemo}
            onResume={resumeGelDemo}
            onUncertain={pauseForUncertainty}
            onStepComplete={markStepComplete}
            onStop={() => endGelDemo("interrupted")}
            onFinish={() => endGelDemo("completed")}
          />
        )}

        {page === "gel-summary" && (
          <GelSummaryPage
            summary={latestSummary}
            onHistory={openHistory}
            onOverview={() => setPage("overview")}
            onNewDemo={startGelDemo}
          />
        )}

        {(page === "movement" || page === "brace") && (
          <FeatureHandoffPage
            feature={page}
            previewShown={featurePreview === page}
            onPreview={() => setFeaturePreview(page)}
            onReturn={() => {
              setFeaturePreview("");
              setPage("overview");
            }}
          />
        )}

        {page === "history" && (
          <HistoryPage
            status={historyStatus}
            sessions={sessionHistory}
            onBack={() => setPage("overview")}
            onStatusChange={setHistoryStatus}
            onRetry={retryHistoryPreview}
          />
        )}

        {page === "profile" && (
          <ProfilePage
            profileDraft={profileDraft}
            message={profileMessage}
            onChange={handleProfileChange}
            onSave={saveProfile}
            onCancel={cancelProfileEdit}
          />
        )}
      </main>
    </div>
  );
}

function NavButton({ active, disabled, onClick, children }) {
  return (
    <button
      className={`nav-link ${active ? "active" : ""}`}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
    >
      {children}
    </button>
  );
}

function ProfilePage({ profileDraft, message, onChange, onSave, onCancel }) {
  return (
    <section className="review-page">
      <button className="back-button" type="button" onClick={onCancel}>
        <span>←</span> Back to overview
      </button>

      <div className="review-heading">
        <div>
          <div className="eyebrow muted-eyebrow">YOUR ACCOUNT</div>
          <h1>Profile management</h1>
          <p>Update the name and workspace label shown in your MyCare sidebar.</p>
        </div>
        <span className="draft-badge">PERSONAL PROFILE</span>
      </div>

      <form className="form-card" onSubmit={onSave}>
        <div className="form-card-heading">
          <div>
            <h2>Your profile</h2>
            <p>These details are saved only in this browser demo.</p>
          </div>
          <span className="review-status">MYCARE</span>
        </div>

        <div className="form-grid">
          <label className="form-field">
            <span className="field-label">Display name</span>
            <input
              name="name"
              value={profileDraft.name}
              onChange={onChange}
              placeholder="Enter your name"
              autoComplete="name"
              required
            />
          </label>

          <label className="form-field">
            <span className="field-label">Workspace name</span>
            <input
              name="workspace"
              value={profileDraft.workspace}
              onChange={onChange}
              placeholder="Enter a workspace name"
              required
            />
          </label>
        </div>

        {message && (
          <div className="review-notice" role="status">
            <span className="notice-icon">i</span>
            <p>{message}</p>
          </div>
        )}

        <div className="form-footer">
          <p>Your profile is for this frontend demo and is not shared.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            <button className="change-file-button" type="button" onClick={onCancel}>
              Cancel
            </button>
            <button className="confirm-button" type="submit">
              Save profile
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}

function OverviewPage({ selectedFile, fileError, onChooseFile, onOpenPlan, onOpenHistory }) {
  return (
    <>
      <section className="welcome">
        <div className="welcome-copy">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            YOUR AFTERCARE SPACE
          </div>
          <h1>Care that feels<br />a little clearer.</h1>
          <p>
            Keep your clinician-approved plan and home-care sessions together
            in one calm, simple space.
          </p>
          <button className="primary-button" type="button" onClick={onChooseFile}>
            Add an approved plan <span>→</span>
          </button>
          {selectedFile && (
            <p className="file-status" role="status">
              Selected file: <strong>{selectedFile}</strong>
            </p>
          )}
        </div>

        <div className="welcome-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-center"><span>+</span></div>
          <div className="art-pill pill-one">Your plan</div>
          <div className="art-pill pill-two">One step at a time</div>
          <span className="art-spark spark-one">✳</span>
          <span className="art-spark spark-two">✦</span>
        </div>
      </section>

      {fileError && (
        <div className="review-notice" role="alert">
          <span className="notice-icon">!</span>
          <p>{fileError}</p>
        </div>
      )}

      <section className="section-heading">
        <div>
          <div className="eyebrow muted-eyebrow">YOUR WORKSPACE</div>
          <h2>A good place to begin</h2>
        </div>
        <span className="sample-label"><span /> READY WHEN YOU ARE</span>
      </section>

      <section className="cards-grid">
        <article className="workspace-card plan-card">
          <div className="card-topline">
            <div className="card-icon plan-icon">＋</div>
            <span className="card-kicker">GET STARTED</span>
          </div>
          <h3>{selectedFile ? "Review your plan" : "Add your care plan"}</h3>
          <p>
            {selectedFile
              ? "Open the plan review screen and enter details from your approved mock plan."
              : "Choose a plan from your clinician. You’ll review its details before confirming it."}
          </p>
          <button className="text-button" type="button" onClick={selectedFile ? onOpenPlan : onChooseFile}>
            {selectedFile ? "Review selected plan" : "Choose a plan file"} <span>→</span>
          </button>
        </article>

        <article className="workspace-card history-card">
          <div className="card-topline">
            <div className="card-icon history-icon">◷</div>
            <span className="card-kicker">YOUR ACTIVITY</span>
          </div>
          <h3>Session history</h3>
          <p>Your completed or interrupted session summaries appear here.</p>
          <div className="empty-state">
            <span className="empty-state-line" />
            <span>Sessions: see history</span>
          </div>
          <button className="text-button" type="button" onClick={onOpenHistory}>
            Open session history <span>→</span>
          </button>
        </article>
      </section>

      <footer className="care-note">
        <span className="note-icon">i</span>
        <p>
          MyCare helps you follow the plan you provide. It doesn’t diagnose or
          change your clinician’s instructions.
        </p>
      </footer>
    </>
  );
}

function PlanReviewPage({
  selectedFile, fileError, draft, sourceChecked, planConfirmed, canConfirm,
  onChange, onSourceCheck, onConfirm, onBack, onChooseAnotherFile, onOpenGel,
}) {
  return (
    <section className="review-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span>←</span> Back to overview
      </button>

      <div className="review-heading">
        <div>
          <div className="eyebrow muted-eyebrow">TREATMENT PLAN</div>
          <h1>Review plan details</h1>
          <p>
            Copy details from your approved mock plan. If it does not mention
            a field, enter “Not specified in source.”
          </p>
        </div>
        <span className="draft-badge">LOCAL UI DEMO</span>
      </div>

      {fileError && (
        <div className="review-notice" role="alert">
          <span className="notice-icon">!</span><p>{fileError}</p>
        </div>
      )}

      <div className="source-file">
        <div className="source-file-icon">▤</div>
        <div className="source-file-text">
          <span>SELECTED FILE</span><strong>{selectedFile}</strong>
        </div>
        <button className="change-file-button" type="button" onClick={onChooseAnotherFile}>
          Choose another
        </button>
      </div>

      <div className="review-notice">
        <span className="notice-icon">i</span>
        <p>This screen does not read the file. These are proposed fields for the frontend demo.</p>
      </div>

      <section className="form-card">
        <div className="form-card-heading">
          <div><h2>Plan information</h2><p>Check every entry against the approved plan.</p></div>
          <span className="review-status">{planConfirmed ? "CONFIRMED" : "DRAFT"}</span>
        </div>

        <div className="form-grid">
          {planFields.map((field) => (
            <label className={`form-field ${field.multiline ? "full-width" : ""}`} key={field.name}>
              <span className="field-label">{field.label}</span>
              {field.multiline ? (
                <textarea
                  name={field.name}
                  value={draft[field.name] || ""}
                  onChange={onChange}
                  placeholder={field.placeholder}
                  rows="3"
                />
              ) : (
                <input
                  name={field.name}
                  value={draft[field.name] || ""}
                  onChange={onChange}
                  placeholder={field.placeholder}
                />
              )}
            </label>
          ))}
        </div>

        <label style={{ display: "flex", gap: "10px", marginTop: "20px", color: "#52685d", fontSize: "12px", lineHeight: "1.5" }}>
          <input type="checkbox" checked={sourceChecked} onChange={onSourceCheck} style={{ marginTop: "2px", accentColor: "#244e42" }} />
          <span>I compared these entries with the source plan.</span>
        </label>

        <div className="form-footer">
          <p>{canConfirm ? "Ready for local demo confirmation. This does not start treatment or save data." : "Complete each field and check the source plan to enable confirmation."}</p>
          <button className="confirm-button" type="button" onClick={onConfirm} disabled={!canConfirm} style={{ background: canConfirm ? "#244e42" : undefined, opacity: canConfirm ? 1 : undefined }}>
            {planConfirmed ? "Plan confirmed" : "Confirm plan"}
          </button>
        </div>

        {planConfirmed && (
          <>
            <div className="review-notice" role="status">
              <span className="notice-icon">✓</span>
              <p>Confirmed for this local demo. No treatment has started and nothing has been saved.</p>
            </div>
            <button className="text-button" type="button" onClick={onOpenGel} style={{ marginTop: "18px" }}>
              Preview gel guidance <span>→</span>
            </button>
          </>
        )}
      </section>
    </section>
  );
}

function GelGuidePage({ session, onBack, onStart, onPause, onResume, onUncertain, onStepComplete, onStop, onFinish }) {
  const status = session?.status || "ready";
  const currentStep = session?.currentStep || 0;

  return (
    <section className="review-page">
      <button className="back-button" type="button" onClick={onBack}><span>←</span> Back to overview</button>
      <div className="review-heading">
        <div>
          <div className="eyebrow muted-eyebrow">GEL GUIDANCE</div>
          <h1>Follow your approved plan</h1>
          <p>This preview uses instruction placeholders. Replace them with approved mock content before demonstrating care steps.</p>
        </div>
        <span className="draft-badge">MOCK CONTENT</span>
      </div>
      <div className="review-notice"><span className="notice-icon">i</span><p>No medicine directions are provided here. Use only approved mock text; don’t guess missing details.</p></div>

      {!session && (
        <section className="form-card">
          <div className="form-card-heading"><div><h2>Ready to preview?</h2><p>This starts a local demo session, not a real treatment record.</p></div><span className="review-status">DEMO</span></div>
          <button className="primary-button" type="button" onClick={onStart}>Start demo session <span>→</span></button>
        </section>
      )}

      {session && (
        <>
          <section className="form-card">
            <div className="form-card-heading">
              <div>
                <h2>{status === "paused" ? "Session paused" : status === "ready-to-finish" ? "Steps reviewed" : "Your instruction steps"}</h2>
                <p>Step {Math.min(currentStep + 1, mockGelSteps.length)} of {mockGelSteps.length}</p>
              </div>
              <span className="review-status">{status === "paused" ? "PAUSED" : "IN PROGRESS"}</span>
            </div>

            <div className="form-grid">
              {mockGelSteps.map((step, index) => (
                <article className="workspace-card" key={step} style={{ minHeight: "auto", gridColumn: "1 / -1", borderColor: index === currentStep ? "#77977f" : undefined }}>
                  <div className="card-topline">
                    <span className="card-kicker">STEP {index + 1}</span>
                    <span className="review-status">{index < session.completedSteps ? "USER MARKED COMPLETE" : index === currentStep ? "CURRENT STEP" : "UP NEXT"}</span>
                  </div>
                  <p style={{ marginTop: "12px" }}>{step}</p>
                </article>
              ))}
            </div>

            {session.uncertaintyObserved && (
              <div className="review-notice" role="status"><span className="notice-icon">i</span><p>You marked that you were unsure. Review the approved plan before continuing; this demo does not provide medical advice.</p></div>
            )}

            {status === "active" && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "20px" }}>
                <button className="change-file-button" type="button" onClick={onPause}>Pause</button>
                <button className="change-file-button" type="button" onClick={onUncertain}>I’m unsure — pause</button>
                <button className="change-file-button" type="button" onClick={onStop}>Stop session</button>
                <button className="primary-button" type="button" onClick={onStepComplete}>Mark step complete <span>→</span></button>
              </div>
            )}
            {status === "paused" && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "20px" }}>
                <button className="primary-button" type="button" onClick={onResume}>Resume demo <span>→</span></button>
                <button className="change-file-button" type="button" onClick={onStop}>Stop session</button>
              </div>
            )}
            {status === "ready-to-finish" && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "20px" }}>
                <button className="primary-button" type="button" onClick={onFinish}>Confirm demo completion <span>→</span></button>
                <button className="change-file-button" type="button" onClick={onStop}>Stop as interrupted</button>
              </div>
            )}
          </section>
          <div className="review-notice"><span className="notice-icon">i</span><p>Completion is recorded only when you confirm it. Stopping records an interruption in this browser demo.</p></div>
        </>
      )}
    </section>
  );
}

function GelSummaryPage({ summary, onHistory, onOverview, onNewDemo }) {
  if (!summary) return null;

  return (
    <section className="review-page">
      <div className="review-heading">
        <div>
          <div className="eyebrow muted-eyebrow">SESSION SUMMARY</div>
          <h1>{summary.outcome === "completed" ? "Session completed" : "Session interrupted"}</h1>
          <p>{summary.date}</p>
        </div>
        <span className="draft-badge">{summary.outcome === "completed" ? "USER-CONFIRMED" : "INTERRUPTED"}</span>
      </div>

      <section className="form-card">
        <div className="form-card-heading"><div><h2>Demo session details</h2><p>This summary exists only in the current browser session.</p></div><span className="review-status">LOCAL DEMO</span></div>
        <p>Steps marked complete: {summary.completedSteps} of {summary.totalSteps}</p>
        <p>Pauses: {summary.pauseCount}</p>
        <p>Uncertainty reported: {summary.uncertaintyObserved ? "Yes" : "No"}</p>
        <p>Completion source: {summary.completionSource}</p>
      </section>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "18px" }}>
        <button className="primary-button" type="button" onClick={onHistory}>View session history <span>→</span></button>
        <button className="change-file-button" type="button" onClick={onNewDemo}>Start another demo</button>
        <button className="change-file-button" type="button" onClick={onOverview}>Back to overview</button>
      </div>

      <footer className="care-note"><span className="note-icon">i</span><p>This summary is a frontend demo and is not saved after the page refreshes.</p></footer>
    </section>
  );
}

function FeatureHandoffPage({ feature, previewShown, onPreview, onReturn }) {
  const isMovement = feature === "movement";

  return (
    <section className="review-page">
      <button className="back-button" type="button" onClick={onReturn}><span>←</span> Return to MyCare</button>
      <div className="review-heading">
        <div>
          <div className="eyebrow muted-eyebrow">{isMovement ? "MOVEMENT" : "BRACE GUIDANCE"}</div>
          <h1>{isMovement ? "Movement feature" : "Brace guidance feature"}</h1>
          <p>This is the MyCare launch and return screen for the feature preview.</p>
        </div>
        <span className="draft-badge">HANDOFF PREVIEW</span>
      </div>

      <section className="form-card">
        <div className="form-card-heading">
          <div>
            <h2>{previewShown ? "Launch boundary preview" : "Feature ready to connect"}</h2>
            <p>{isMovement ? "The movement feature will appear here when connected." : "The brace guidance feature will appear here when connected."}</p>
          </div>
          <span className="review-status">PREVIEW</span>
        </div>
        <div className="review-notice"><span className="notice-icon">i</span><p>This placeholder does not open the camera or process movement. The feature itself will be connected later.</p></div>
        <p>{isMovement ? "Movement results and tracking feedback will be provided by the connected feature." : "Supported positioning cues and unverified checks will be shown by the connected feature."}</p>
        {previewShown && <div className="review-notice" role="status"><span className="notice-icon">✓</span><p>Handoff preview shown. No camera feature has been opened.</p></div>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "20px" }}>
          <button className="primary-button" type="button" onClick={onPreview}>Preview launch handoff <span>→</span></button>
          <button className="change-file-button" type="button" onClick={onReturn}>Return to MyCare</button>
        </div>
      </section>
    </section>
  );
}

function HistoryPage({ status, sessions, onBack, onStatusChange, onRetry }) {
  return (
    <section className="review-page">
      <button className="back-button" type="button" onClick={onBack}><span>←</span> Back to overview</button>
      <div className="review-heading">
        <div>
          <div className="eyebrow muted-eyebrow">YOUR ACTIVITY</div>
          <h1>Session history</h1>
          <p>Review completed or interrupted demo session summaries.</p>
        </div>
        <span className="draft-badge">LOCAL DEMO</span>
      </div>

      <HistoryStatusCard status={status} sessions={sessions} onRetry={onRetry} />

      <section className="form-card" style={{ marginTop: "16px" }}>
        <div className="form-card-heading"><div><h2>Preview states</h2><p>Prototype controls for viewing each history screen.</p></div><span className="review-status">LOCAL DEMO</span></div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          <button className="change-file-button" type="button" onClick={() => onStatusChange(sessions.length ? "loaded" : "empty")}>Show available history</button>
          <button className="change-file-button" type="button" onClick={() => onStatusChange("loading")}>Show loading state</button>
          <button className="change-file-button" type="button" onClick={() => onStatusChange("error")}>Show error state</button>
        </div>
      </section>

      <div className="review-notice"><span className="notice-icon">i</span><p>Session summaries are held only in this browser demo; they are not persisted.</p></div>
    </section>
  );
}

function HistoryStatusCard({ status, sessions, onRetry }) {
  if (status === "loading") {
    return (
      <article className="workspace-card history-card">
        <div className="card-topline"><div className="card-icon history-icon">◌</div><span className="card-kicker">DEMO LOADING STATE</span></div>
        <h3>Loading session history…</h3>
        <p>Session summaries will appear here when available.</p>
      </article>
    );
  }

  if (status === "error") {
    return (
      <article className="workspace-card history-card">
        <div className="card-topline"><div className="card-icon history-icon">!</div><span className="card-kicker">DEMO ERROR STATE</span></div>
        <h3>History couldn’t be loaded</h3>
        <p>This is a preview of the error screen, not a real connection error.</p>
        <button className="text-button" type="button" onClick={onRetry}>Try again <span>→</span></button>
      </article>
    );
  }

  if (sessions.length > 0) {
    return (
      <section className="cards-grid">
        {sessions.map((session) => (
          <article className="workspace-card history-card" key={session.id}>
            <div className="card-topline">
              <div className="card-icon history-icon">◷</div>
              <span className="card-kicker">{session.outcome === "completed" ? "COMPLETED" : "INTERRUPTED"}</span>
            </div>
            <h3>{session.outcome === "completed" ? "User-confirmed completion" : "Session interrupted"}</h3>
            <p>{session.date}</p>
            <p>Steps: {session.completedSteps} of {session.totalSteps}</p>
            <p>Pauses: {session.pauseCount}</p>
            <p>Uncertainty reported: {session.uncertaintyObserved ? "Yes" : "No"}</p>
          </article>
        ))}
      </section>
    );
  }

  return (
    <article className="workspace-card history-card">
      <div className="card-topline"><div className="card-icon history-icon">◷</div><span className="card-kicker">DEMO EMPTY STATE</span></div>
      <h3>No sessions yet</h3>
      <p>When a demo session ends, its summary will appear here.</p>
      <div className="empty-state"><span className="empty-state-line" /><span>No summaries saved in this demo</span></div>
    </article>
  );
}

export default App;