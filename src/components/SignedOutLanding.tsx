import { Calendar, FolderOpen, Mail, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

const HERO_IMAGE = '/src/assets/images/student_desk_editorial_1798006078112.jpg';

export function SignedOutLanding({ onSignIn, isSigningIn, notice }: SignedOutLandingProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-slate-900 flex flex-col">
      <header className="w-full max-w-[1280px] mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-8 border-b border-[#e4e7ec]">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          ScholarDesk
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <span className="whitespace-nowrap shrink-0">Study Agent</span>
          <span className="whitespace-nowrap shrink-0">Calendar</span>
          <span className="whitespace-nowrap shrink-0">Drive Notes</span>
          <span className="whitespace-nowrap shrink-0">Approvals</span>
        </nav>
        <button
          type="button"
          onClick={onSignIn}
          disabled={isSigningIn}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          {isSigningIn ? 'Connecting...' : 'Sign in'}
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 md:px-10 py-10 md:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-slate-500">
              Smart student assistant · Persistent study memory
            </p>
            <h1 className="mt-3 text-4xl md:text-[2.75rem] font-bold tracking-tight leading-[1.12] text-slate-900 [text-wrap:balance]">
              Manage assignments, exams, and study schedules in one calm desk.
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-[54ch]">
              Sign in with Google to connect your real academic workspace. ScholarDesk remembers your subjects, preferred study hours, deadlines, and learning progress across days — and always asks your permission before submitting work, emailing lecturers, deleting files, or changing exam dates.
            </p>

            <div className="mt-8 flex flex-col items-start gap-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <span className="gsi-material-button-icon" aria-hidden="true">
                  <svg viewBox="0 0 48 48" width="18" height="18">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                </span>
                <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              {notice && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5 max-w-md">
                  {notice}
                </p>
              )}
            </div>

            <div className="mt-10 pt-6 border-t border-[#e4e7ec] grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-[#1d4ed8] mt-1 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Google Calendar</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    View exam dates and approve schedule updates before they save.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FolderOpen className="w-4 h-4 text-[#1d4ed8] mt-1 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Google Drive</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Organize lecture notes and assignment drafts in subject folders.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#1d4ed8] mt-1 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Gmail Drafts</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Draft emails to lecturers and send only after your explicit approval.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#1d4ed8] mt-1 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Human Approval Gates</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Submissions, emails, deletions, and schedule edits always wait for you.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-lg overflow-hidden border border-[#e4e7ec] bg-slate-100 min-h-[320px] lg:min-h-[500px]">
              {!imgFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Calm university desk with laptop, open notebook, and computer science textbooks"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-8 text-center">
                  <ShieldCheck className="w-10 h-10 text-slate-500 mb-3" />
                  <p className="text-sm font-semibold text-slate-800">ScholarDesk Academic Workspace</p>
                  <p className="text-xs text-slate-600 mt-1">Sign in with Google to access your calendar, notes, and deadlines.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
