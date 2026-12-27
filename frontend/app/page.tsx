"use client";

import { useEffect, useState } from "react";

interface ServerStatus {
  status: string;
  application: string;
  version: string;
}

export default function Home() {
  const [server, setServer] = useState<ServerStatus | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("http://localhost:3001/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Server unavailable");
        }
        return response.json();
      })
      .then((data) => setServer(data))
      .catch(() => setError(true));
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-10 shadow-xl">

        <h1 className="text-4xl font-bold">
          Recruit<span className="text-violet-400">Flow</span>
        </h1>

        <p className="mt-2 text-slate-400">
          Recruitment Management System
        </p>

        <div className="mt-8 space-y-4">
          <div className="flex justify-between">
            <span>Frontend</span>
            <span className="text-green-400">● Online</span>
          </div>

          <div className="flex justify-between">
            <span>Backend</span>

            {error ? (
              <span className="text-red-400">● Error</span>
            ) : server?.status === "online" ? (
              <span className="text-green-400">● Online</span>
            ) : (
              <span className="text-yellow-400">Connecting...</span>
            )}
          </div>

          <div className="flex justify-between">
            <span>Version</span>
            <span>{server?.version ?? "—"}</span>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-700 pt-5">
          <p className="text-sm text-slate-400">
            RecruitFlow CRM © 2026
          </p>
        </div>

      </div>
    </main>
  );
}