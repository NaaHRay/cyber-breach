"use client";

import { useState } from "react";

export function AdminLogin({ onLogin, error }: { onLogin: (pw: string) => void; error?: string }) {
  const [pw, setPw] = useState("");
  return (
    <div className="paper" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onLogin(pw);
        }}
        style={{ display: "grid", gap: 16, width: "min(100%, 360px)", border: "2px solid var(--fg)", padding: 24 }}
      >
        <h1 className="heading">ADMIN</h1>
        <label style={{ display: "grid", gap: 8 }}>
          <span className="label">PASSWORD</span>
          <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </label>
        {error && (
          <p className="state-wrong" role="alert" style={{ padding: "4px 12px" }}>
            {error}
          </p>
        )}
        <button className="btn" disabled={!pw}>
          ENTER
        </button>
      </form>
    </div>
  );
}
