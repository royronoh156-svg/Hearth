import { useState } from 'react';
import { ArrowRight, AtSign, Lock, Users } from 'lucide-react';

interface LandingAuthProps {
  onSignIn: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
  inviteUsername: string | null;
}

export function LandingAuth({
  onSignIn,
  isLoading,
  error,
  inviteUsername,
}: LandingAuthProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Hearth
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#privacy" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              No phone numbers
            </a>
          </nav>
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={isLoading}
            className="px-4 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoading ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              {inviteUsername && (
                <p className="text-sm font-medium text-teal-700 mb-3">
                  Invited to text <span className="font-mono-handle">@{inviteUsername}</span>
                </p>
              )}
              <h1
                className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] mb-5"
                style={{ textWrap: 'balance' }}
              >
                Text your family using only usernames.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                A quiet, private space for parents, siblings, kids, and grandparents to stay close using simple <span className="font-mono-handle text-slate-900">@handles</span> instead of phone numbers or SIM cards.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 mb-10">
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-xl bg-teal-700 text-white text-base font-medium hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span>{isLoading ? 'Connecting...' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-sm text-slate-500">
                  No phone number required · Free for family
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-8 px-4 py-3 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-800"
                >
                  {error}
                </div>
              )}

              <div
                id="how-it-works"
                className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-200"
              >
                <div>
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-1.5">
                    <AtSign className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>Pick a @username</span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Choose a handle like <span className="font-mono-handle">@mama</span> or <span className="font-mono-handle">@leo_k</span> in seconds.
                  </p>
                </div>
                <div id="privacy">
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-1.5">
                    <Lock className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>Zero phone sync</span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Works on tablets, laptops, and phones without sharing any number.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-1.5">
                    <Users className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>Family circles</span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Start private 1-on-1 chats or shared family group rooms anytime.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-white relative min-h-[320px] lg:h-full">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_family_hearth_1797084573850.jpg"
                    alt="Warm sunlit family dining table with ceramic coffee mugs and afternoon window shadows"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-100 via-slate-50 to-teal-50 flex flex-col items-center justify-center p-10 text-center">
                    <AtSign className="w-12 h-12 text-teal-700 mb-3" />
                    <p className="font-display text-lg font-semibold text-slate-800">
                      Hearth Family Messenger
                    </p>
                    <p className="text-sm text-slate-600 mt-1">
                      Username-only messaging for the people closest to you
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
