import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LoginPage } from '../../features/auth/pages/LoginPage';
import { RegisterForm } from '../../features/auth/components/RegisterForm';
import { VerifyEmailForm } from '../../features/auth/pages/VerifyEmailForm';
import { ForgotPasswordForm } from '../../features/auth/pages/ForgotPasswordForm';
import { ResetPasswordForm } from '../../features/auth/pages/ResetPasswordForm';
import { neon } from '../../features/auth/lib/neon';

vi.mock('../../features/auth/lib/neon', () => ({
  neon: {
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
    emailOtp: { verifyEmail: vi.fn(), resetPassword: vi.fn() },
    forgetPassword: { emailOtp: vi.fn() },
  },
}));

/** Shows where the form navigated to, including query string and router state. */
function CurrentLocation() {
  const location = useLocation();
  return (
    <output aria-label="Current location">
      {location.pathname}
      {location.search}
      {location.state ? ` ${JSON.stringify(location.state)}` : ''}
    </output>
  );
}

function renderAt(element: React.ReactElement, path = '/form', state?: unknown) {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }]}
    >
      <Routes>
        <Route path={path.split('?')[0]} element={element} />
        <Route path="*" element={<CurrentLocation />} />
      </Routes>
    </MemoryRouter>,
  );
}

const location = () => screen.getByRole('status', { name: 'Current location' });

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('LoginPage', () => {
  it('asks for a required email and a hidden password', () => {
    renderAt(<LoginPage />);

    expect(screen.getByLabelText('Email Address')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Email Address')).toBeRequired();
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Password')).toBeRequired();
    expect(screen.getByRole('button', { name: 'Log In' })).toHaveAttribute('type', 'submit');
  });

  it('does not sign in until the player presses Log In', async () => {
    renderAt(<LoginPage />);

    await userEvent.type(screen.getByLabelText('Email Address'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 's3cret!');

    expect(neon.signIn.email).not.toHaveBeenCalled();
    expect(screen.queryByRole('status', { name: 'Current location' })).not.toBeInTheDocument();
  });

  it('signs in with the typed credentials and opens the main menu', async () => {
    vi.mocked(neon.signIn.email).mockResolvedValue({ data: {}, error: null } as never);
    renderAt(<LoginPage />);

    await userEvent.type(screen.getByLabelText('Email Address'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 's3cret!');
    await userEvent.click(screen.getByRole('button', { name: 'Log In' }));

    expect(neon.signIn.email).toHaveBeenCalledWith({ email: 'ada@example.com', password: 's3cret!' });
    expect(location()).toHaveTextContent('/main-menu');
  });

  it('shows the error returned by the auth service', async () => {
    vi.mocked(neon.signIn.email).mockResolvedValue({ data: null, error: { message: 'Wrong password' } } as never);
    renderAt(<LoginPage />);

    await userEvent.type(screen.getByLabelText('Email Address'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Log In' }));

    expect(await screen.findByText('Wrong password')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Current location' })).not.toBeInTheDocument();
  });

  it('falls back to a generic message when the error has none', async () => {
    vi.mocked(neon.signIn.email).mockRejectedValue({});
    renderAt(<LoginPage />);

    await userEvent.type(screen.getByLabelText('Email Address'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Log In' }));

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
  });

  it.each([
    ['Forgot your password?', '/forgot-password'],
    ['Need an account? Register here', '/register'],
  ])('"%s" links to %s', async (button, path) => {
    renderAt(<LoginPage />);
    await userEvent.click(screen.getByRole('button', { name: button }));
    expect(location()).toHaveTextContent(path);
  });
});

describe('RegisterForm', () => {
  it('creates an account named after the email and asks for verification', async () => {
    vi.mocked(neon.signUp.email).mockResolvedValue({ data: {}, error: null } as never);
    renderAt(<RegisterForm />);

    await userEvent.type(screen.getByLabelText('Email Address'), 'grace+rr@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'p4ssword');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));

    expect(neon.signUp.email).toHaveBeenCalledWith({ email: 'grace+rr@example.com', password: 'p4ssword', name: 'grace+rr' });
    expect(location()).toHaveTextContent('/verify-email?email=grace%2Brr%40example.com');
  });

  it('shows the service error, or a generic one', async () => {
    vi.mocked(neon.signUp.email).mockResolvedValueOnce({ data: null, error: { message: 'Email already used' } } as never);
    vi.mocked(neon.signUp.email).mockRejectedValueOnce({});
    renderAt(<RegisterForm />);
    await userEvent.type(screen.getByLabelText('Email Address'), 'grace@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'p');

    await userEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByText('Email already used')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByText('Registration failed')).toBeInTheDocument();
  });

  it('links back to login', async () => {
    renderAt(<RegisterForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Already have an account? Log In' }));
    expect(location()).toHaveTextContent('/login');
  });
});

describe('VerifyEmailForm', () => {
  it('pre-fills the email from the link, verifies the code and redirects', async () => {
    vi.mocked(neon.emailOtp.verifyEmail).mockResolvedValue({ data: {}, error: null } as never);
    renderAt(<VerifyEmailForm />, '/verify?email=ada%40example.com');

    expect(screen.getByLabelText('Email Address')).toHaveValue('ada@example.com');
    await userEvent.type(screen.getByLabelText('Verification Code'), '123456');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.click(screen.getByRole('button', { name: 'Verify Email' }));

    expect(neon.emailOtp.verifyEmail).toHaveBeenCalledWith({ email: 'ada@example.com', otp: '123456' });
    expect(await screen.findByText('Email verified successfully! Redirecting...')).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(1500);
    expect(await screen.findByRole('status', { name: 'Current location' })).toHaveTextContent('/menu');
  });

  it('lets the user type an email when the link has none, and shows errors', async () => {
    vi.mocked(neon.emailOtp.verifyEmail).mockResolvedValueOnce({ data: null, error: { message: 'Code expired' } } as never);
    vi.mocked(neon.emailOtp.verifyEmail).mockRejectedValueOnce({});
    renderAt(<VerifyEmailForm />, '/verify');

    expect(screen.getByLabelText('Email Address')).toHaveValue('');
    await userEvent.type(screen.getByLabelText('Email Address'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Verification Code'), '000000');

    await userEvent.click(screen.getByRole('button', { name: 'Verify Email' }));
    expect(await screen.findByText('Code expired')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Verify Email' }));
    expect(await screen.findByText('Verification failed. Invalid or expired code.')).toBeInTheDocument();
    expect(screen.queryByText('Code expired')).not.toBeInTheDocument();
  });

  it('links back to login', async () => {
    renderAt(<VerifyEmailForm />, '/verify');
    await userEvent.click(screen.getByRole('button', { name: 'Back to Login' }));
    expect(location()).toHaveTextContent('/login');
  });
});

describe('ForgotPasswordForm', () => {
  it('sends a reset code and passes the email on to the reset page', async () => {
    let resolve: (value: unknown) => void = () => {};
    vi.mocked(neon.forgetPassword.emailOtp).mockReturnValue(new Promise((r) => (resolve = r)) as never);
    renderAt(<ForgotPasswordForm />);

    await userEvent.type(screen.getByLabelText('Email Address'), 'ada@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send Reset Code' }));
    expect(screen.getByRole('button', { name: 'Sending...' })).toBeInTheDocument();

    resolve({ data: {}, error: null });
    expect(await screen.findByRole('status', { name: 'Current location' })).toHaveTextContent(
      '/reset-password {"email":"ada@example.com"}',
    );
    expect(neon.forgetPassword.emailOtp).toHaveBeenCalledWith({ email: 'ada@example.com' });
  });

  it('shows the error and re-enables the button', async () => {
    vi.mocked(neon.forgetPassword.emailOtp).mockResolvedValueOnce({ data: null, error: { message: 'Unknown email' } } as never);
    vi.mocked(neon.forgetPassword.emailOtp).mockRejectedValueOnce({});
    renderAt(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText('Email Address'), 'nobody@example.com');

    await userEvent.click(screen.getByRole('button', { name: 'Send Reset Code' }));
    expect(await screen.findByText('Unknown email')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Send Reset Code' }));
    expect(await screen.findByText('Failed to send reset code')).toBeInTheDocument();
  });

  it('links back to login', async () => {
    renderAt(<ForgotPasswordForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Back to Login' }));
    expect(location()).toHaveTextContent('/login');
  });
});

describe('ResetPasswordForm', () => {
  it('uses the email handed over by the forgot-password page and sets the new password', async () => {
    vi.mocked(neon.emailOtp.resetPassword).mockResolvedValue({ data: {}, error: null } as never);
    renderAt(<ResetPasswordForm />, '/reset', { email: 'ada@example.com' });

    expect(screen.getByLabelText('Email Address')).toHaveValue('ada@example.com');
    expect(screen.getByLabelText('Email Address')).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Recovery Code (OTP)'), '654321');
    await userEvent.type(screen.getByLabelText('New Password'), 'n3w-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Set New Password' }));

    expect(neon.emailOtp.resetPassword).toHaveBeenCalledWith({ email: 'ada@example.com', otp: '654321', password: 'n3w-pass' });
    expect(location()).toHaveTextContent('/menu');
  });

  it('shows errors, with an empty email when opened directly', async () => {
    vi.mocked(neon.emailOtp.resetPassword).mockResolvedValueOnce({ data: null, error: { message: 'Bad code' } } as never);
    vi.mocked(neon.emailOtp.resetPassword).mockRejectedValueOnce({});
    renderAt(<ResetPasswordForm />, '/reset');

    expect(screen.getByLabelText('Email Address')).toHaveValue('');
    await userEvent.type(screen.getByLabelText('Recovery Code (OTP)'), '1');
    await userEvent.type(screen.getByLabelText('New Password'), '2');

    await userEvent.click(screen.getByRole('button', { name: 'Set New Password' }));
    expect(await screen.findByText('Bad code')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Set New Password' }));
    expect(await screen.findByText('Invalid or expired code')).toBeInTheDocument();
  });

  it('links back to login', async () => {
    renderAt(<ResetPasswordForm />, '/reset');
    await userEvent.click(screen.getByRole('button', { name: 'Back to Login' }));
    expect(location()).toHaveTextContent('/login');
  });
});
