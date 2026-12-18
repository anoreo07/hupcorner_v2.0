import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import FacebookProvider from 'next-auth/providers/facebook';
import GithubProvider from 'next-auth/providers/github';
import bcrypt from 'bcryptjs';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: 'admin-credentials',
      name: 'Admin Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) return null;

        const adminUsername = (process.env.ADMIN_USERNAME || 'admin').trim();
        const adminPasswordHash = (process.env.ADMIN_PASSWORD_HASH || '').trim();
        const adminPassword = process.env.ADMIN_PASSWORD || '';

        if (credentials.username.trim() !== adminUsername) return null;
        if (adminPasswordHash) {
          const isValid = await bcrypt.compare(credentials.password, adminPasswordHash);
          if (!isValid) return null;
        } else {
          if (!adminPassword || credentials.password !== adminPassword) return null;
        }
        return {
          id: '1',
          name: 'Administrator',
          email: 'admin@hupcorner.vercel.app',
          role: 'ADMIN',
        };
      },
    }),
    CredentialsProvider({
      id: 'credentials',
      name: 'Email & Mật khẩu',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Mật khẩu', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        const normalizedEmail = credentials.email.trim().toLowerCase();
        const supabase = getSupabaseAdmin();
        const { data: raw } = await (supabase.from('users') as any)
          .select('id, email, name, role, username, avatar_url, password_hash, status, locked_until')
          .ilike('email', normalizedEmail)
          .maybeSingle();
        if (!raw) return null;
        const user = raw as {
          status: string;
          locked_until: string | null;
          password_hash: string | null;
          id: string;
          email: string;
          name: string;
          role: string;
          username: string;
          avatar_url: string | null;
        };
        if (user.status === 'DELETED') return null;
        if (user.status === 'LOCKED' && user.locked_until && new Date(user.locked_until) > new Date()) return null;
        if (!user.password_hash) return null;
        const isValid = await bcrypt.compare(credentials.password, user.password_hash);
        if (!isValid) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          username: user.username,
          avatar_url: user.avatar_url,
        };
      },
    }),
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
    ...(process.env.FACEBOOK_CLIENT_ID && process.env.FACEBOOK_CLIENT_SECRET
      ? [
          FacebookProvider({
            clientId: process.env.FACEBOOK_CLIENT_ID,
            clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
          }),
        ]
      : []),
    ...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
      ? [
          GithubProvider({
            clientId: process.env.GITHUB_CLIENT_ID,
            clientSecret: process.env.GITHUB_CLIENT_SECRET,
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider && account.provider !== 'credentials' && account.provider !== 'admin-credentials') {
        const email = user.email?.trim().toLowerCase();
        if (!email) return false;

        const supabase = getSupabaseAdmin();
        const { data: existingUser } = await (supabase.from('users') as any)
          .select('id, status, locked_until')
          .ilike('email', email)
          .maybeSingle();

        if (existingUser) {
          if (existingUser.status === 'DELETED') return false;
          if (existingUser.status === 'LOCKED' && existingUser.locked_until && new Date(existingUser.locked_until) > new Date()) {
            return false;
          }
          return true;
        }

        // Auto-register user in DB
        let baseUsername = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (!baseUsername || baseUsername.length < 3) baseUsername = `user_${baseUsername || 'hup'}`;

        let uniqueUsername = baseUsername;
        let counter = 1;

        while (counter <= 50) {
          const { data: checkUser } = await (supabase.from('users') as any)
            .select('id')
            .eq('username', uniqueUsername)
            .maybeSingle();

          if (!checkUser) break;
          uniqueUsername = `${baseUsername}${counter}`;
          counter++;
        }

        const { error: insertError } = await (supabase.from('users') as any)
          .insert({
            email,
            name: user.name || uniqueUsername,
            username: uniqueUsername,
            avatar_url: user.image || null,
            role: 'USER',
            status: 'ACTIVE',
          });

        if (insertError) {
          console.error('Failed to auto-register OAuth user in DB:', insertError);
          return false;
        }
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as any).role;
        token.name = user.name;
        if ((user as any).username) token.username = (user as any).username;
        if ((user as any).avatar_url !== undefined) token.avatar_url = (user as any).avatar_url;
        token.id = user.id;
      }

      const isEnvAdmin = isAdminRole(token.role as string | undefined) && !isValidUuid(token.id);
      if (token.email && !isEnvAdmin) {
        const supabase = getSupabaseAdmin();
        const { data: raw } = await (supabase.from('users') as any)
          .select('id, role, username, avatar_url, name, status')
          .ilike('email', String(token.email).trim().toLowerCase())
          .maybeSingle();
        if (raw) {
          const eu = raw as {
            role: string;
            username: string;
            avatar_url: string | null;
            id: string;
            name: string;
            status: string;
          };
          if (eu.status === 'DELETED') {
            return { ...token, revoked: true };
          }
          token.role = eu.role;
          token.username = eu.username;
          token.avatar_url = eu.avatar_url;
          token.id = eu.id;
          token.name = eu.name;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if ((token as any).revoked) {
        return { ...session, user: undefined } as any;
      }
      if (session.user) {
        (session.user as any).role = token.role;
        (session.user as any).username = token.username;
        (session.user as any).avatar_url = token.avatar_url;
        (session.user as any).id = token.id;
        session.user.name = token.name as string;
        session.user.email = token.email as string;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
    newUser: '/register',
  },
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60,
  },
  secret: process.env.NEXTAUTH_SECRET,
};
