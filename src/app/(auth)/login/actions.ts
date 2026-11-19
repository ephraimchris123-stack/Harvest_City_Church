
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function signIn(formData: FormData) {
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();

  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    redirect('/login?error=Enter%20your%20email%20and%20password.');
  }

  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    console.error('HCCMS AUTHENTICATION ERROR:', {
      message: error.message,
      status: error.status,
      code: error.code,
      name: error.name,
    });

    redirect('/login?error=Sign-in%20failed.%20Check%20your%20details.');
  }

  redirect('/dashboard');
}

export async function signOut() {
  const supabase = await createClient();

  await supabase.auth.signOut();

  redirect('/login');
}
