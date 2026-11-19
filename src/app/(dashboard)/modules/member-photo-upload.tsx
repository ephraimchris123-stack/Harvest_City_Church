'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { uploadMemberPhoto } from './actions';

export default function MemberPhotoUpload({ memberId }: { memberId: string }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState('');

  return (
    <form
      action={(fd) =>
        startTransition(async () => {
          setMessage('');
          const result = await uploadMemberPhoto(fd);
          if (result.success !== true) {
            setMessage('Photo upload failed. Please try again.');
            return;
          }
          setMessage('Photo updated successfully.');
          router.refresh();
        })
      }
      className="mt-4"
    >
      <input type="hidden" name="member_id" value={memberId} />
      <label className="block text-xs font-medium text-[#607067]">
        Upload profile photo (JPG, PNG or WebP · max 5 MB)
        <input
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          disabled={busy}
          className="mt-2 block w-full text-sm"
        />
      </label>
      <button
        disabled={busy}
        className="mt-3 rounded-xl bg-[#1d6545] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'Uploading…' : 'Upload Photo'}
      </button>
      {message && <p className="mt-2 text-xs text-[#607067]">{message}</p>}
    </form>
  );
}
