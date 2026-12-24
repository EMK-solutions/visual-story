"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { User as UserIcon, LogOut as LogOutIcon } from "lucide-react";
import { signOut } from "@emk/auth/actions/sign-out";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { cn, hasEnvVars } from "@/lib/utils";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";

export interface UserMenuProps {
  user?: SupabaseUser | null;
  loading?: boolean;
}

export function UserMenu({ user: propUser, loading: propLoading = false }: UserMenuProps) {
  const t = useTranslations();
  const locale = useLocale();
  // Only used when no `user` prop is given and the menu fetches the user itself.
  const [fetchedUser, setFetchedUser] = useState<SupabaseUser | null>(null);
  const [fetchDone, setFetchDone] = useState(false);
  const isControlled = propUser !== undefined;
  const user = isControlled ? propUser : fetchedUser;
  const loading = propLoading || (!isControlled && !fetchDone);
  const [avatarError, setAvatarError] = useState(false);
  const router = useRouter();

  // If user is provided as prop, use it; otherwise fetch independently
  useEffect(() => {
    // If user is passed as prop, skip fetching
    if (propUser !== undefined) {
      return;
    }

    const getUser = async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      setFetchedUser(data.user);
      setFetchDone(true);
    };

    getUser();

    // Listen for auth changes
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setFetchedUser(session?.user ?? null);
      setAvatarError(false);
    });

    return () => subscription.unsubscribe();
  }, [propUser]);

  const handleLogout = async () => {
    await signOut(createClient());
    router.push("/");
  };

  // Without Supabase nobody can log in.
  if (loading || !hasEnvVars) {
    return null;
  }

  if (!user) {
    return (
      <Button asChild variant="ghost" size="sm">
        <Link href={`/${locale}/auth/login`}>{t('navigation.login')}</Link>
      </Button>
    );
  }

  const email = user?.email;
  const displayName = user.user_metadata?.full_name || user.user_metadata?.name || email?.split('@')[0];
  const avatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture;
  const showAvatar = avatarUrl && !avatarError;

  const ICON_SIZE = 16;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={email ?? displayName} className="relative h-8 w-8 p-0 rounded-full">
          {showAvatar ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="h-full w-full rounded-full object-cover"
              onError={() => setAvatarError(true)}
            />
          ) : (
            <UserIcon size={ICON_SIZE} className="text-muted-foreground" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            {displayName && <p className="text-sm font-medium leading-none">{displayName}</p>}
            {email && (
              <p className="text-xs leading-none text-muted-foreground">
                {email}
              </p>
            )}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer"
          onClick={handleLogout}
        >
          <LogOutIcon className={cn("mr-2 h-4 w-4")} />
          <span>{t('navigation.logout')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
