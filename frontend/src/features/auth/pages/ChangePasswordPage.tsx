import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../foundation/components/button/Button';
import { changePassword } from '../api/changePassword';

export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const submitting = useRef(false);

  const handleSubmit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setError('');
    setSuccess(false);
    if (!currentPassword || !newPassword || !confirmation) {
      setError('Please fill in all password fields.');
      return;
    }
    if (newPassword !== confirmation) {
      setError('The new passwords do not match.');
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      const failure = await changePassword(currentPassword, newPassword);
      if (failure) setError(failure);
      else setSuccess(true);
    } finally {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmation('');
      submitting.current = false;
      setPending(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 text-left" aria-label="Change password" aria-busy={pending}>
        {[
          {
            id: 'current-password',
            label: 'Current Password',
            value: currentPassword,
            setValue: setCurrentPassword,
            autoComplete: 'current-password',
          },
          {
            id: 'new-password',
            label: 'New Password',
            value: newPassword,
            setValue: setNewPassword,
            autoComplete: 'new-password',
          },
          {
            id: 'confirm-password',
            label: 'Confirm New Password',
            value: confirmation,
            setValue: setConfirmation,
            autoComplete: 'new-password',
          },
        ].map(({ id, label, value, setValue, autoComplete }) => (
          <div key={id}>
            <label htmlFor={id} className="mb-1 block text-sm font-bold text-slate-300">
              {label}
            </label>
            <input
              id={id}
              type="password"
              required
              autoComplete={autoComplete}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setSuccess(false);
              }}
              disabled={pending}
              className="w-full rounded border border-slate-700 bg-slate-800 p-2 text-white focus:border-robot-orange focus:outline-none"
            />
          </div>
        ))}
        <p className="text-sm text-slate-300">Your account password rules are checked securely when you submit.</p>
        {error && (
          <p role="alert" className="text-sm font-bold text-red-500">
            {error}
          </p>
        )}
        {success && <output className="text-sm font-bold text-green-500">Your password was changed successfully.</output>}
        <Button type="submit" size="large" disabled={pending}>
          {pending ? 'Changing password...' : 'Change Password'}
        </Button>
      </form>
      <Link to="/main-menu" className="mt-4 block text-center text-sm text-slate-400 underline">
        Back to Main Menu
      </Link>
    </>
  );
}
