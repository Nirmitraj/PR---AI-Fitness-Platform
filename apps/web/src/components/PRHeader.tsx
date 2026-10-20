
"use client";

import Link from "next/link";

import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";

import { Activity, Dumbbell } from "lucide-react";

export default function PRHeader() {
  return (
    <header className="border-b border-white/10 bg-[#0B0F0E] text-white">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link
          href="/"
          className="flex items-center gap-2"
        >
          <div className="rounded-lg bg-lime-400 p-2 text-black">
            <Activity size={22} />
          </div>

          <span className="text-xl font-bold">
            PR
          </span>
        </Link>

        <div className="flex items-center gap-5">
          <Link
            href="/exercises"
            className="flex items-center gap-2 text-sm text-gray-300 hover:text-white"
          >
            <Dumbbell size={17} />
            Exercises
          </Link>

          {/* Visible only to signed-in users */}
          <Show when="signed-in">
            <Link
              href="/portfolio"
              className="text-sm text-gray-300 hover:text-white"
            >
              Portfolio
            </Link>

            <UserButton />
          </Show>

          {/* Visible only to signed-out users */}
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button
                type="button"
                className="text-sm text-gray-300 hover:text-white"
              >
                Sign In
              </button>
            </SignInButton>

            <SignUpButton mode="modal">
              <button
                type="button"
                className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-black hover:bg-lime-300"
              >
                Sign Up
              </button>
            </SignUpButton>
          </Show>
        </div>
      </nav>
    </header>
  );
}
