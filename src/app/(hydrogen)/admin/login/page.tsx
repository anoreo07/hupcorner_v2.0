'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { signIn, useSession } from 'next-auth/react';
import { toast } from 'react-hot-toast';
import { isAdminRole } from '@/lib/auth-helpers';
import { Shield, Eye, EyeOff, ArrowLeft, Lock, Loader2 } from 'lucide-react';

export default function AdminLoginPage() {
  const { data: session, status } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (status === 'authenticated' && isAdminRole((session?.user as any)?.role)) {
      window.location.replace('/admin/dashboard');
    }
  }, [status, session]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await signIn('admin-credentials', {
        username: username.trim(),
        password,
        redirect: false,
      });

      if (!result || result.error || !result.ok) {
        setError('Tên đăng nhập hoặc mật khẩu quản trị không đúng.');
        toast.error('Thông tin đăng nhập không hợp lệ');
      } else {
        toast.success('Xin chào, Admin');
        window.location.assign('/admin/dashboard');
      }
    } catch {
      setError('Không thể kết nối tới máy chủ xác thực.');
      toast.error('Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper flex flex-col justify-between">
      {/* Top editorial bar */}
      <header className="border-b border-ink bg-paper">
        <div className="arionear-container h-16 flex items-center justify-between">
          <Link href="/home" className="inline-flex items-center gap-2 font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter hover:text-ink transition-colors">
            <ArrowLeft size={14} /> Trang chủ HUP Corner
          </Link>
          <span className="font-mono text-meta uppercase tracking-[0.14em] text-red">
            CỔNG QUẢN TRỊ
          </span>
        </div>
      </header>

      {/* Center login card */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md border-2 border-ink bg-paper shadow-[8px_8px_0px_0px_#111]">
          {/* Black masthead strip */}
          <div className="bg-black text-paper px-7 py-5 border-b-2 border-ink flex items-center justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-red-light">
                HUP CORNER &bull; RESTRICTED ACCESS
              </p>
              <h1 className="font-serif text-heading-3 font-bold text-paper mt-1">
                Truy cập Quản trị
              </h1>
            </div>
            <div className="w-11 h-11 border border-paper/30 flex items-center justify-center shrink-0">
              <Shield size={20} strokeWidth={1.6} className="text-red-light" />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-7 md:p-8 space-y-5">
            <p className="font-sans text-body-sm text-ink-lighter">
              Đăng nhập bằng tài khoản quản trị hệ thống để kiểm duyệt tài liệu, xác nhận sinh viên và quản lý nội dung.
            </p>

            {error && (
              <div className="border-2 border-red bg-red/5 px-4 py-3">
                <p className="font-sans text-body-sm text-red font-medium">{error}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="admin-username" className="label-red block">
                Tên đăng nhập
              </label>
              <input
                id="admin-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-field"
                placeholder="Nhập tên đăng nhập admin"
                autoComplete="username"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="label-red block">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pr-11"
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-lighter hover:text-ink transition-colors"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full mt-2 disabled:opacity-50"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Lock size={15} />}
              {loading ? 'Đang xác thực...' : 'Đăng nhập quản trị'}
            </button>
          </form>
        </div>
      </main>

      <footer className="border-t border-ink/20 py-4 text-center">
        <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
          HUP Corner &middot; Hệ thống Quản trị &middot; {new Date().getFullYear()}
        </p>
      </footer>
    </div>
  );
}
