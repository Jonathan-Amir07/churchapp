'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import { Button, Input, Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui';
import { useNotificationStore } from '@/stores/notifications.store';
import { apiClient } from '@/lib/apiClient';

/** Opened from the emailed reset link: /reset-password?token=... */
function ResetPasswordForm() {
  const isEn = useLocale() === 'en';
  const router = useRouter();
  const token = useSearchParams().get('token');
  const addToast = useNotificationStore((state) => state.addToast);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < 8) {
      addToast(isEn ? 'Password must be at least 8 characters' : 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل', 'error');
      return;
    }
    if (password !== confirmPassword) {
      addToast(isEn ? "Passwords don't match" : 'كلمتا المرور غير متطابقتين', 'error');
      return;
    }

    setLoading(true);
    try {
      await apiClient.post('/auth/reset-password', { token, password });
      addToast(isEn ? 'Password updated. You can sign in now.' : 'تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.', 'success');
      router.push('/login');
    } catch {
      addToast(
        isEn ? 'This reset link is invalid or has expired.' : 'رابط إعادة التعيين غير صالح أو انتهت صلاحيته.',
        'error',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto relative py-12">
      <Card variant="elevated" className="overflow-hidden border border-outline-variant bg-surface-container-lowest/90 backdrop-blur-md shadow-elevated">
        <div className="h-2 bg-gradient-to-r from-primary via-primary-container to-secondary-container" />

        <CardHeader className="text-center pt-8 pb-4">
          <CardTitle className="text-2xl font-extrabold tracking-tight text-on-surface">
            {isEn ? 'Reset Password' : 'إعادة تعيين كلمة المرور'}
          </CardTitle>
          <CardDescription className="text-sm font-medium text-on-surface-variant/80 mt-1.5">
            {token
              ? isEn ? 'Enter your new password below' : 'أدخل كلمة المرور الجديدة'
              : isEn ? 'This page must be opened from a reset link.' : 'يجب فتح هذه الصفحة من رابط إعادة التعيين.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 pt-4">
          {token ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label={isEn ? 'New Password' : 'كلمة المرور الجديدة'}
                type="password"
                placeholder="••••••••"
                icon="lock"
                disabled={loading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                showPasswordToggle
                required
              />
              <Input
                label={isEn ? 'Confirm New Password' : 'تأكيد كلمة المرور الجديدة'}
                type="password"
                placeholder="••••••••"
                icon="lock"
                disabled={loading}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                showPasswordToggle
                required
              />
              <Button type="submit" variant="primary" fullWidth size="lg" loading={loading} className="mt-6">
                {isEn ? 'Update Password' : 'تحديث كلمة المرور'}
              </Button>
            </form>
          ) : (
            <Link href="/login" className="block w-full">
              <Button variant="outline" fullWidth size="lg">
                {isEn ? 'Back to Sign In' : 'العودة لتسجيل الدخول'}
              </Button>
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
