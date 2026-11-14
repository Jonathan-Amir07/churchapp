'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { Button, Input, Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui';
import { useNotificationStore } from '@/stores/notifications.store';
import { apiClient, ApiError } from '@/lib/apiClient';

/**
 * Shown after signing in with a temporary password (and reachable later to
 * change a password voluntarily). The API verifies the current password.
 */
export default function ChangePasswordPage() {
  const isEn = useLocale() === 'en';
  const addToast = useNotificationStore((state) => state.addToast);

  const [currentPassword, setCurrentPassword] = useState('');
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
    if (password === currentPassword) {
      addToast(isEn ? 'Choose a password different from the current one' : 'اختر كلمة مرور مختلفة عن الحالية', 'error');
      return;
    }

    setLoading(true);
    try {
      await apiClient.post('/auth/change-password', {
        currentPassword,
        newPassword: password,
      });
      addToast(isEn ? 'Password updated!' : 'تم تحديث كلمة المرور بنجاح!', 'success');
      // "/login" sends a signed-in user to the dashboard of their role.
      window.location.assign('/login');
    } catch (err) {
      const wrongCurrent = err instanceof ApiError && err.status === 400;
      addToast(
        wrongCurrent
          ? isEn ? 'The current password is incorrect' : 'كلمة المرور الحالية غير صحيحة'
          : isEn ? 'Could not update the password. Try again.' : 'تعذر تحديث كلمة المرور. حاول مرة أخرى.',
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
            {isEn ? 'Change your password' : 'تغيير كلمة المرور'}
          </CardTitle>
          <CardDescription className="text-sm mt-1.5 px-4 text-on-surface-variant font-bold">
            {isEn
              ? 'If you signed in with a temporary password, choose your own password to continue.'
              : 'إذا دخلت بكلمة مرور مؤقتة، اختر كلمة مرور خاصة بك للمتابعة.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 pt-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label={isEn ? 'Current (temporary) password' : 'كلمة المرور الحالية (المؤقتة)'}
              type="password"
              placeholder="••••••••"
              icon="key"
              disabled={loading}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              showPasswordToggle
              required
            />
            <Input
              label={isEn ? 'New password' : 'كلمة المرور الجديدة'}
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
              label={isEn ? 'Confirm new password' : 'تأكيد كلمة المرور الجديدة'}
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
              {isEn ? 'Update & continue' : 'تحديث والمتابعة'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
