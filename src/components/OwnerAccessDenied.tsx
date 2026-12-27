import { ShieldAlert } from 'lucide-react';
import { UserProfile } from '../types';

interface OwnerAccessDeniedProps {
  featureName: string;
  userProfile: UserProfile | null;
}

export function OwnerAccessDenied({ featureName, userProfile }: OwnerAccessDeniedProps) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4 py-12 pb-28 lg:pb-12">
      <div className="w-full rounded-2xl border border-[#FECACA] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold tracking-tight text-[#111827]">
          Akses khusus Owner
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
          Halaman <strong>{featureName}</strong> hanya dapat diakses oleh akun dengan role{' '}
          <span className="font-mono font-semibold text-[#111827]">owner</span>. Akun Anda saat ini
          ({userProfile?.email || 'pengguna'}) terdaftar sebagai{' '}
          <span className="font-mono font-semibold text-[#B91C1C]">
            {userProfile?.role || 'tidak diketahui'}
          </span>
          .
        </p>
      </div>
    </div>
  );
}
