'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import {
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
  ArrowRight,
  ArrowLeft,
  Upload,
  X,
  ImageIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';

type Step = 1 | 2 | 3;

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_CARD_SIZE = 5 * 1024 * 1024;

export function RegisterForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'USER' | 'PHARMACY_STUDENT'>('USER');
  const [description, setDescription] = useState('');

  const [emailError, setEmailError] = useState('');
  const [checkingEmail, setCheckingEmail] = useState(false);
  const emailCheckTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Step 3: Student verification with image file upload
  const [studentFullName, setStudentFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [studentCardFile, setStudentCardFile] = useState<File | null>(null);
  const [studentCardPreview, setStudentCardPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const cardInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (emailCheckTimer.current) clearTimeout(emailCheckTimer.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (studentCardPreview) URL.revokeObjectURL(studentCardPreview);
    };
  }, [studentCardPreview]);

  const validateStep1 = () => {
    if (!name.trim() || !email.trim() || !password || !confirmPassword) {
      setError('Vui lòng điền đầy đủ thông tin');
      return false;
    }
    if (password.length < 8) {
      setError('Mật khẩu phải có ít nhất 8 ký tự');
      return false;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Email không hợp lệ');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    if (!username.trim() || username.trim().length < 3) {
      setError('Username phải có ít nhất 3 ký tự');
      return false;
    }
    const usernameRegex = /^[a-zA-Z0-9_]+$/;
    if (!usernameRegex.test(username.trim())) {
      setError('Username chỉ được chứa chữ cái, số và dấu gạch dưới');
      return false;
    }
    return true;
  };

  const checkEmailExists = useCallback(async (rawEmail: string) => {
    const trimmed = rawEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return;
    setCheckingEmail(true);
    setEmailError('');
    try {
      const res = await fetch(`/api/auth/check-email?email=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (data.exists) {
        setEmailError('Email này đã được sử dụng');
      }
    } catch {
      // ignore network errors
    } finally {
      setCheckingEmail(false);
    }
  }, []);

  const handleEmailBlur = () => {
    if (emailError) return;
    if (emailCheckTimer.current) clearTimeout(emailCheckTimer.current);
    emailCheckTimer.current = setTimeout(() => checkEmailExists(email), 500);
  };

  const handleNextToStep2 = () => {
    setError('');
    if (!validateStep1()) return;
    if (emailError) {
      setError(emailError);
      return;
    }
    setStep(2);
  };

  const handleNextToStep3 = () => {
    setError('');
    if (validateStep2()) {
      if (role === 'PHARMACY_STUDENT') {
        if (!studentFullName && name.trim()) {
          setStudentFullName(name.trim());
        }
        setStep(3);
      } else {
        handleSubmit();
      }
    }
  };

  const handleCardFileSelect = (file: File | null) => {
    if (!file) return;
    setError('');
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Ảnh thẻ sinh viên chỉ hỗ trợ định dạng JPG, PNG, WEBP hoặc GIF');
      return;
    }
    if (file.size > MAX_CARD_SIZE) {
      setError('Ảnh thẻ sinh viên tối đa 5MB');
      return;
    }
    if (studentCardPreview) URL.revokeObjectURL(studentCardPreview);
    setStudentCardFile(file);
    setStudentCardPreview(URL.createObjectURL(file));
  };

  const removeCardFile = () => {
    setStudentCardFile(null);
    if (studentCardPreview) URL.revokeObjectURL(studentCardPreview);
    setStudentCardPreview(null);
    if (cardInputRef.current) cardInputRef.current.value = '';
  };

  const handleSubmit = async (verifyData?: { full_name: string; student_id: string; card_file: File }) => {
    setLoading(true);
    setError('');

    try {
      const normalizedEmail = email.trim().toLowerCase();
      let res: Response;

      if (role === 'PHARMACY_STUDENT' && verifyData) {
        const formData = new FormData();
        formData.append('email', normalizedEmail);
        formData.append('password', password);
        formData.append('name', name.trim());
        formData.append('username', username.trim());
        if (description.trim()) formData.append('description', description.trim());
        formData.append('is_pharmacy_student', 'true');
        formData.append('student_full_name', verifyData.full_name.trim());
        formData.append('student_id', verifyData.student_id.trim());
        formData.append('student_card_file', verifyData.card_file);

        res = await fetch('/api/auth/register', {
          method: 'POST',
          body: formData,
        });
      } else {
        res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: normalizedEmail,
            password,
            name: name.trim(),
            username: username.trim(),
            description: description.trim() || undefined,
          }),
        });
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || 'Không thể tạo tài khoản');
        setLoading(false);
        return;
      }

      const result = await signIn('credentials', {
        email: normalizedEmail,
        password,
        redirect: false,
      });

      if (result?.error) {
        router.push('/login');
        return;
      }

      if (role === 'PHARMACY_STUDENT') {
        try {
          sessionStorage.setItem('hup_corner_pending_pharmacy_notice', '1');
        } catch {}
      }

      router.push('/home');
      router.refresh();
    } catch {
      setError('Đã có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep3Submit = () => {
    setError('');
    if (!studentFullName.trim() || !studentId.trim()) {
      setError('Vui lòng điền đầy đủ họ tên và mã sinh viên');
      return;
    }
    if (!studentCardFile) {
      setError('Vui lòng tải lên ảnh thẻ sinh viên để admin xét duyệt');
      return;
    }
    handleSubmit({
      full_name: studentFullName,
      student_id: studentId,
      card_file: studentCardFile,
    });
  };

  return (
    <div className="space-y-5">
      {/* Step indicator */}
      <div className="flex items-center gap-3 mb-6">
        {([1, 2, 3] as Step[]).map((s) => (
          <div key={s} className="flex items-center gap-3">
            <span
              className={`font-mono text-meta uppercase tracking-[0.15em] ${
                step >= s ? 'text-red' : 'text-ink-lighter'
              }`}
            >
              {step > s ? '✓' : `0${s}`}
            </span>
            {s < 3 && <div className={`w-8 h-px ${step > s ? 'bg-red' : 'bg-ink/20'}`} />}
          </div>
        ))}
      </div>

      <div>
        <h2 className="font-serif text-heading-3 font-bold text-ink tracking-tight">
          {step === 1 ? 'Tạo tài khoản' : step === 2 ? 'Hoàn tất hồ sơ' : 'Xác nhận sinh viên'}
        </h2>
        <p className="subheading mt-1">
          {step === 1
            ? 'Đăng ký miễn phí trong vài giây'
            : step === 2
            ? 'Thiết lập hồ sơ cá nhân của bạn'
            : 'Xác nhận bạn là sinh viên trường Đại học Dược'}
        </p>
      </div>

      {error && (
        <div className="border border-red px-4 py-3 bg-red/5">
          <p className="font-sans text-body-sm text-red font-medium">{error}</p>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="name" className="label-red block">
              Họ và tên
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nguyễn Văn A"
              required
              className="input-field"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-email" className="label-red block">
              Email học viên
            </label>
            <input
              id="reg-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailError('');
              }}
              onBlur={handleEmailBlur}
              placeholder="your@email.com"
              required
              className={`input-field ${emailError ? 'border-red' : ''}`}
            />
            {checkingEmail && <p className="font-sans text-caption text-ink-lighter">Đang kiểm tra email...</p>}
            {emailError && <p className="font-sans text-caption text-red">{emailError}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-password" className="label-red block">
              Mật khẩu (tối thiểu 8 ký tự)
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={8}
                className="input-field pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-lighter hover:text-ink"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-password" className="label-red block">
              Xác nhận mật khẩu
            </label>
            <div className="relative">
              <input
                id="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="input-field pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-lighter hover:text-ink"
                aria-label={showConfirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button type="button" onClick={handleNextToStep2} className="btn-primary w-full">
            Tiếp tục <ArrowRight size={16} />
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="username" className="label-red block">
              Username
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="nguyenvan_a"
              required
              className="input-field"
            />
          </div>

          <div className="space-y-1.5">
            <label className="label-red block">Vai trò của bạn</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRole('USER')}
                className={`p-4 border text-left transition-all ${
                  role === 'USER'
                    ? 'border-ink bg-ink text-paper'
                    : 'border-ink/30 bg-paper text-ink hover:border-ink'
                }`}
              >
                <p className="font-serif font-bold text-sm">Sinh viên thông thường</p>
                <p className="font-sans text-caption mt-1 opacity-70">Truy cập tài liệu Public</p>
              </button>
              <button
                type="button"
                onClick={() => setRole('PHARMACY_STUDENT')}
                className={`p-4 border text-left transition-all ${
                  role === 'PHARMACY_STUDENT'
                    ? 'border-ink bg-ink text-paper'
                    : 'border-ink/30 bg-paper text-ink hover:border-ink'
                }`}
              >
                <p className="font-serif font-bold text-sm">Sinh viên Đại học Dược</p>
                <p className="font-sans text-caption mt-1 opacity-70">Truy cập tất cả tài liệu + Video</p>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="desc" className="label-red block">
              Mô tả bản thân (không bắt buộc)
            </label>
            <textarea
              id="desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Giới thiệu ngắn về bản thân..."
              rows={3}
              className="input-field resize-none"
            />
          </div>

          <div className="flex gap-3">
            <button type="button" onClick={() => setStep(1)} className="btn-outline flex-1">
              <ArrowLeft size={16} /> Quay lại
            </button>
            <button
              type="button"
              onClick={handleNextToStep3}
              disabled={loading}
              className="btn-primary flex-1 disabled:opacity-50"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : null}
              {role === 'PHARMACY_STUDENT' ? 'Xác nhận sinh viên →' : 'Hoàn tất đăng ký →'}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="border border-red/30 bg-red/5 p-4">
            <p className="font-sans text-body-sm text-ink">
              Vui lòng cung cấp thông tin và tải lên ảnh chụp rõ nét thẻ sinh viên để xác nhận bạn là sinh viên Trường Đại học Dược. Ảnh chỉ dùng để Admin xét duyệt.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="student-full-name" className="label-red block">
              Tên sinh viên *
            </label>
            <input
              id="student-full-name"
              type="text"
              value={studentFullName}
              onChange={(e) => setStudentFullName(e.target.value)}
              placeholder="Nguyễn Văn A"
              className="input-field"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="student-id" className="label-red block">
              Mã sinh viên *
            </label>
            <input
              id="student-id"
              type="text"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="21010001"
              className="input-field"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="label-red block">Ảnh thẻ sinh viên *</label>

            {studentCardPreview && studentCardFile ? (
              <div className="border-2 border-ink bg-paper-light p-3 space-y-3">
                <div className="border border-ink/30 bg-paper flex items-center justify-center overflow-hidden">
                  <img
                    src={studentCardPreview}
                    alt="Xem trước ảnh thẻ sinh viên"
                    className="w-full max-h-64 object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <ImageIcon size={14} className="text-ink-lighter shrink-0" />
                    <span className="font-mono text-[11px] text-ink truncate">{studentCardFile.name}</span>
                    <span className="font-mono text-[11px] text-ink-lighter shrink-0">
                      ({(studentCardFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => cardInputRef.current?.click()}
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink hover:text-red underline"
                    >
                      Đổi ảnh
                    </button>
                    <button
                      type="button"
                      onClick={removeCardFile}
                      className="p-1 border border-ink/30 text-ink-lighter hover:border-red hover:text-red"
                      aria-label="Xoá ảnh thẻ"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => cardInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    cardInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleCardFileSelect(e.dataTransfer.files?.[0] || null);
                }}
                className={`border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                  dragOver
                    ? 'border-red bg-red/5'
                    : 'border-ink/40 hover:border-ink hover:bg-paper-light/60'
                }`}
              >
                <Upload size={24} className="mx-auto text-ink-lighter mb-2" strokeWidth={1.5} />
                <p className="font-serif font-bold text-body-sm text-ink">
                  Nhấn để chọn hoặc kéo thả ảnh thẻ sinh viên
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-1">
                  JPG, PNG, WEBP hoặc GIF &bull; Tối đa 5MB
                </p>
              </div>
            )}

            <input
              ref={cardInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => handleCardFileSelect(e.target.files?.[0] || null)}
              className="hidden"
            />
          </div>

          {loading && (
            <div className="border-2 border-ink bg-paper-light p-4 flex items-start gap-3">
              <Loader2 size={18} className="animate-spin text-red shrink-0 mt-0.5" />
              <div>
                <p className="font-serif font-bold text-body-sm text-ink">
                  Đang tạo tài khoản &amp; gửi hồ sơ xác minh Sinh viên Dược...
                </p>
                <p className="font-sans text-caption text-ink-lighter mt-0.5">
                  Vui lòng giữ nguyên trang và không chuyển hướng cho đến khi quá trình hoàn tất.
                </p>
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button type="button" onClick={() => setStep(2)} disabled={loading} className="btn-outline flex-1 disabled:opacity-50">
              <ArrowLeft size={16} /> Quay lại
            </button>
            <button
              type="button"
              onClick={handleStep3Submit}
              disabled={loading}
              className="btn-primary flex-1 disabled:opacity-50"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
              {loading ? 'Đang tạo tài khoản...' : 'Xác nhận & tạo tài khoản →'}
            </button>
          </div>
        </div>
      )}

      <p className="text-center font-sans text-body-sm text-ink-lighter">
        Đã có tài khoản?{' '}
        <Link href="/login" className="text-red font-semibold hover:underline">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
