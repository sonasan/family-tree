import React, { useState } from "react";
import { ArrowRight, KeyRound, PlusCircle, ShieldCheck, Sparkles, Users } from "lucide-react";
import { ROLE_META, type PublicFamilyState, type Role, type SessionInfo } from "../../shared/types.js";
import { api } from "../api.js";
import { MandalaCrest, ToranDivider } from "./HeritageOrnaments.js";

interface EntryPortalProps {
  onAuthenticated: (session: SessionInfo, state: PublicFamilyState) => void;
}

export function EntryPortal({ onAuthenticated }: EntryPortalProps) {
  const [mode, setMode] = useState<"join" | "create">("join");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Join form
  const [joinCode, setJoinCode] = useState("SAMAJ-1947");
  const [displayName, setDisplayName] = useState("");
  const [requestedRole, setRequestedRole] = useState<Role>("master");
  const [pin, setPin] = useState("1947");

  // Create form
  const [newCode, setNewCode] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [ancestralGam, setAncestralGam] = useState("");
  const [description, setDescription] = useState("");
  const [masterPin, setMasterPin] = useState("");
  const [editorPin, setEditorPin] = useState("");
  const [founderName, setFounderName] = useState("");
  const [founderGujaratiName, setFounderGujaratiName] = useState("");
  const [founderBirthDate, setFounderBirthDate] = useState("");
  const [founderBirthPlace, setFounderBirthPlace] = useState("");

  const applySuperGrovePreset = () => {
    setMode("join");
    setError(null);
    setJoinCode("SAMAJ-500");
    setRequestedRole("master");
    setDisplayName("Harishbhai Patel");
    setPin("1947");
  };

  const applyDemoPreset = (role: Role) => {
    setMode("join");
    setError(null);
    setJoinCode("SAMAJ-1947");
    setRequestedRole(role);
    if (role === "master") {
      setDisplayName("Harishbhai Patel");
      setPin("1947");
    } else if (role === "editor") {
      setDisplayName("Priya Patel");
      setPin("2026");
    } else {
      setDisplayName("Aarav Patel");
      setPin("");
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.joinFamily({
        code: joinCode,
        displayName: displayName || "Family Guest",
        requestedRole,
        pin: requestedRole === "member" ? undefined : pin
      });
      onAuthenticated(res.session, res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join family tree.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.createFamily({
        code: newCode,
        name: familyName,
        ancestralGam,
        description,
        masterPin,
        editorPin: editorPin || undefined,
        founderName,
        founderGujaratiName: founderGujaratiName || undefined,
        founderBirthDate: founderBirthDate || undefined,
        founderBirthPlace: founderBirthPlace || undefined
      });
      onAuthenticated(res.session, res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create family tree.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen haveli-pattern flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl my-auto">
        {/* Header Emblem */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-3">
            <MandalaCrest className="w-12 h-12" />
            <div className="text-left">
              <div className="flex items-baseline gap-2.5">
                <h1 className="font-heritage text-3xl sm:text-4xl font-bold tracking-wider text-[#FAF3E6]">
                  FAMILY TREE
                </h1>
                <span className="font-gujarati text-xl text-[#F0B94B]">સમાજ</span>
              </div>
              <p className="text-xs uppercase tracking-[0.28em] text-[#E6C687]/80">
                Samaj · Living Gujarati Heritage Chronicle
              </p>
            </div>
          </div>
          <p className="max-w-2xl mx-auto text-sm sm:text-base text-[#E6C687]/85 font-serif-editorial italic text-lg">
            Interactive 3D Banyan Treehouse Village &amp; multiplayer family lineage with Kula Pramukh approvals,
            personal profiles, birthplaces (Gam), and full version control.
          </p>
          <div className="max-w-md mx-auto mt-3">
            <ToranDivider />
          </div>
        </div>

        {/* Main Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Auth Card */}
          <div className="lg:col-span-7 rounded-2xl bg-[#1F1426]/92 border border-[#D4942A]/40 shadow-2xl backdrop-blur-md overflow-hidden">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 border-b border-[#D4942A]/25 bg-[#160E1C]/80">
              <button
                type="button"
                onClick={() => {
                  setMode("join");
                  setError(null);
                }}
                className={`py-3.5 px-4 text-sm font-medium flex items-center justify-center gap-2 transition ${
                  mode === "join"
                    ? "text-[#F0B94B] border-b-2 border-[#D4942A] bg-[#D4942A]/10"
                    : "text-[#E6C687]/65 hover:text-[#FAF3E6]"
                }`}
              >
                <KeyRound className="w-4 h-4" />
                Join with Family Code
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("create");
                  setError(null);
                }}
                className={`py-3.5 px-4 text-sm font-medium flex items-center justify-center gap-2 transition ${
                  mode === "create"
                    ? "text-[#F0B94B] border-b-2 border-[#D4942A] bg-[#D4942A]/10"
                    : "text-[#E6C687]/65 hover:text-[#FAF3E6]"
                }`}
              >
                <PlusCircle className="w-4 h-4" />
                Create New Family Tree
              </button>
            </div>

            <div className="p-6">
              {error && (
                <div className="mb-4 rounded-lg border border-[#C53B3C]/60 bg-[#9E2A2B]/25 px-3.5 py-2.5 text-sm text-[#FFD5D5]">
                  {error}
                </div>
              )}

              {mode === "join" ? (
                <form onSubmit={handleJoin} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1.5">
                        Family Code
                      </label>
                      <input
                        type="text"
                        required
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="e.g. SAMAJ-1947"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3.5 py-2.5 text-sm text-[#FAF3E6] font-mono tracking-wider focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1.5">
                        Your Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Kush Patel"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3.5 py-2.5 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-2">
                      Access Role
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(["master", "editor", "member"] as Role[]).map((r) => {
                        const meta = ROLE_META[r];
                        const active = requestedRole === r;
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              setRequestedRole(r);
                              if (r === "member") setPin("");
                            }}
                            className={`text-left rounded-xl p-3 border transition ${
                              active
                                ? "bg-[#D4942A]/18 border-[#F0B94B] shadow-md"
                                : "bg-[#140D19]/70 border-[#D4942A]/25 hover:border-[#D4942A]/55"
                            }`}
                          >
                            <div className="font-heritage text-xs font-semibold text-[#F5CE75]">
                              {meta.gujaratiTitle}
                            </div>
                            <div className="text-[11px] text-[#FAF3E6]/85 mt-0.5">
                              {meta.englishSubtitle}
                            </div>
                            <div className="font-gujarati text-[10px] text-[#E6C687]/65 mt-1">
                              {meta.gujaratiScript}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {requestedRole !== "member" && (
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1.5">
                        {requestedRole === "master"
                          ? "Kula Pramukh (Family Master) PIN"
                          : "Vansha Lekhak (Editor) PIN"}
                      </label>
                      <input
                        type="password"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder={requestedRole === "master" ? "Enter Master PIN" : "Enter Editor PIN"}
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3.5 py-2.5 text-sm text-[#FAF3E6] tracking-widest focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 rounded-xl bg-gradient-to-r from-[#C4811E] via-[#D4942A] to-[#B8731A] hover:from-[#D4942A] hover:to-[#E2A53B] text-[#1A1020] font-semibold py-3 px-5 flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? "Entering Haveli..." : "Enter Family Tree"}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleCreate} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Family Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={familyName}
                        onChange={(e) => setFamilyName(e.target.value)}
                        placeholder="e.g. Patel Parivar"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Custom Family Code *
                      </label>
                      <input
                        type="text"
                        required
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                        placeholder="e.g. PATEL-2026"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] font-mono tracking-wider focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Ancestral Gam (Village / City)
                      </label>
                      <input
                        type="text"
                        value={ancestralGam}
                        onChange={(e) => setAncestralGam(e.target.value)}
                        placeholder="e.g. Anand, Gujarat"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Your Name (Founder) *
                      </label>
                      <input
                        type="text"
                        required
                        value={founderName}
                        onChange={(e) => setFounderName(e.target.value)}
                        placeholder="e.g. Kush Patel"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Gujarati Name
                      </label>
                      <input
                        type="text"
                        value={founderGujaratiName}
                        onChange={(e) => setFounderGujaratiName(e.target.value)}
                        placeholder="કુશ પટેલ"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Your Birthday
                      </label>
                      <input
                        type="date"
                        value={founderBirthDate}
                        onChange={(e) => setFounderBirthDate(e.target.value)}
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Your Birthplace
                      </label>
                      <input
                        type="text"
                        value={founderBirthPlace}
                        onChange={(e) => setFounderBirthPlace(e.target.value)}
                        placeholder="City, State"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Master PIN (min 4 chars) *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={masterPin}
                        onChange={(e) => setMasterPin(e.target.value)}
                        placeholder="For Kula Pramukh"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                        Editor PIN (optional)
                      </label>
                      <input
                        type="password"
                        value={editorPin}
                        onChange={(e) => setEditorPin(e.target.value)}
                        placeholder="For Vansha Lekhak"
                        className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs uppercase tracking-wider text-[#E6C687]/80 mb-1">
                      Family Chronicle Note
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Short note about your family roots..."
                      className="w-full rounded-lg bg-[#140D19] border border-[#D4942A]/40 px-3 py-2 text-sm text-[#FAF3E6] focus:outline-none focus:border-[#F0B94B]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 rounded-xl bg-gradient-to-r from-[#C4811E] via-[#D4942A] to-[#B8731A] hover:from-[#D4942A] hover:to-[#E2A53B] text-[#1A1020] font-semibold py-3 px-5 flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? "Founding Chronicle..." : "Create Family Tree & Enter as Kula Pramukh"}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Right: Sample Heritage Tree Quick-Login & Cultural Guide */}
          <div className="lg:col-span-5 space-y-4">
            <div className="parchment-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#9E2A2B]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Sample Heritage Tree
                </span>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#3B2314]/10 text-[#3B2314] border border-[#D4942A]/50">
                  SAMAJ-1947
                </span>
              </div>
              <h2 className="font-heritage text-lg font-bold text-[#3B2314]">
                Desai–Patel Parivar
              </h2>
              <p className="text-xs text-[#5B3B24] mt-1 leading-relaxed">
                Pre-loaded 4-generation Charotar Gujarati lineage (Anand, Ahmedabad, Surat, Vadodara,
                Mumbai, London &amp; Edison) with version history and a pending approval item. Click a role to fill credentials:
              </p>

              <div className="mt-3.5 space-y-2">
                <button
                  type="button"
                  onClick={applySuperGrovePreset}
                  className="w-full text-left rounded-xl px-3.5 py-2.5 bg-gradient-to-r from-[#8B2C5D] via-[#B84A27] to-[#C97E1F] hover:brightness-110 text-[#FAF3E6] transition flex items-center justify-between shadow-md cursor-pointer"
                >
                  <div>
                    <div className="font-heritage text-xs font-bold text-white flex items-center gap-1.5">
                      ✨ Explore 500-Member Super-Grove
                    </div>
                    <div className="text-[11px] text-amber-100/90">
                      Code: <span className="font-mono font-semibold">SAMAJ-500</span> · 10 Connected Banyan Trees · 6 Gens
                    </div>
                  </div>
                  <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => applyDemoPreset("master")}
                  className="w-full text-left rounded-xl px-3.5 py-2.5 bg-[#3B2314] hover:bg-[#4F301C] text-[#FAF3E6] transition flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-heritage text-xs font-semibold text-[#F0B94B]">
                      Kula Pramukh · Family Master
                    </div>
                    <div className="text-[11px] text-[#E6C687]/80">
                      Harishbhai Patel · PIN: <span className="font-mono">1947</span>
                    </div>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-[#F0B94B]" />
                </button>

                <button
                  type="button"
                  onClick={() => applyDemoPreset("editor")}
                  className="w-full text-left rounded-xl px-3.5 py-2.5 bg-[#1F6E6C]/15 hover:bg-[#1F6E6C]/25 border border-[#1F6E6C]/40 text-[#3B2314] transition flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-heritage text-xs font-semibold text-[#165250]">
                      Vansha Lekhak · Editor
                    </div>
                    <div className="text-[11px] text-[#5B3B24]">
                      Priya Patel · PIN: <span className="font-mono">2026</span>
                    </div>
                  </div>
                  <Users className="w-4 h-4 text-[#165250]" />
                </button>

                <button
                  type="button"
                  onClick={() => applyDemoPreset("member")}
                  className="w-full text-left rounded-xl px-3.5 py-2.5 bg-[#9E2A2B]/10 hover:bg-[#9E2A2B]/20 border border-[#9E2A2B]/35 text-[#3B2314] transition flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-heritage text-xs font-semibold text-[#8C1F20]">
                      Sadasya · Member (Read-Only + Suggestions)
                    </div>
                    <div className="text-[11px] text-[#5B3B24]">
                      Aarav Patel · No PIN required
                    </div>
                  </div>
                  <Users className="w-4 h-4 text-[#8C1F20]" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#1F1426]/80 border border-[#D4942A]/25 p-4 text-xs text-[#E6C687]/80 space-y-1.5">
              <div className="font-heritage text-[#F0B94B] text-xs uppercase tracking-wider">
                Multiplayer Tip
              </div>
              <p className="leading-relaxed">
                Open a second browser tab and join <span className="font-mono text-[#FAF3E6]">SAMAJ-1947</span>{" "}
                as <strong>Sadasya</strong> while staying signed in here as <strong>Kula Pramukh</strong> to
                watch live presence, real-time approval proposals, and version snapshots sync instantaneously.
              </p>
            </div>
          </div>
        </div>
      </div>

      <footer className="text-center text-[11px] text-[#E6C687]/45 mt-8">
        Family Tree · Samaj (સમાજ) — Crafted for living family heritage
      </footer>
    </div>
  );
}
