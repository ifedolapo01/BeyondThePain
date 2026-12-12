"use client";

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when resizing to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Mobile menu: move focus into it, keep Tab inside it, close on Escape and return focus.
  useEffect(() => {
    if (!isOpen) return;
    const menu = menuRef.current;
    const focusables = () => Array.from(menu?.querySelectorAll<HTMLElement>('a[href], button') ?? []);
    focusables()[0]?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [menuButtonRef.current, ...focusables()].filter(Boolean) as HTMLElement[];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Prevent scroll when menu is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  const navLinks = [
    { href: '/stories', label: 'Stories', color: 'hover:text-accent' },
    { href: '/encouragement', label: 'Encouragement', color: 'hover:text-accent' },
    { href: '/resources', label: 'Resources', color: 'hover:text-secondary' },
    { href: '/awareness', label: 'Awareness', color: 'hover:text-accent' },
    { href: '/about', label: 'About', color: 'hover:text-accent' },
    { href: '/saved', label: 'Saved', color: 'hover:text-secondary' },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100 shadow-sm">
      <div className="max-w-5xl mx-auto flex items-center justify-between px-6 py-4">
        <Link 
          href="/" 
          className="text-xl font-bold tracking-tight text-accent transition-colors hover:text-accent-hover z-50 flex items-center"
          onClick={() => setIsOpen(false)}
        >
          <div className="relative w-8 h-8 flex items-center justify-center -ml-1 mr-1.5 shrink-0">
            {/* Decorative: the link already says "Beyond the Pain". Served resized, not as the 150 KB original. */}
            <Image
              src="/logo.png"
              alt=""
              width={1024}
              height={558}
              sizes="72px"
              loading="eager"
              className="absolute w-[220%] max-w-none h-auto object-contain drop-shadow-sm pointer-events-none"
            />
          </div>
          Beyond the Pain
        </Link>

        {/* Desktop Navigation */}
        <nav aria-label="Main" className="hidden lg:flex items-center gap-8 text-sm font-medium">
          {navLinks.map((link) => (
            <Link 
              key={link.href}
              href={link.href}
              aria-current={isCurrent(link.href) ? 'page' : undefined}
              className={`${isCurrent(link.href) ? 'text-gray-900 underline decoration-2 underline-offset-8 decoration-accent' : 'text-gray-700'} ${link.color} transition-colors`}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/submit"
            className="px-5 py-2.5 rounded-full bg-accent text-white hover:bg-accent-hover transition-all shadow-sm hover:shadow-md hover:scale-105 active:scale-95"
          >
            Share your story
          </Link>
        </nav>

        {/* Mobile Menu Button */}
        <button
          ref={menuButtonRef}
          className="lg:hidden z-50 p-3 -mr-3 text-gray-700"
          onClick={() => setIsOpen(!isOpen)}
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isOpen}
          aria-controls="mobile-menu"
        >
          <div className="w-6 h-5 relative flex flex-col justify-between">
            <motion.span 
              animate={isOpen ? { rotate: 45, y: 8 } : { rotate: 0, y: 0 }}
              className="w-full h-0.5 bg-current rounded-full origin-left transition-colors"
            />
            <motion.span 
              animate={isOpen ? { opacity: 0 } : { opacity: 1 }}
              className="w-full h-0.5 bg-current rounded-full transition-colors"
            />
            <motion.span 
              animate={isOpen ? { rotate: -45, y: -8 } : { rotate: 0, y: 0 }}
              className="w-full h-0.5 bg-current rounded-full origin-left transition-colors"
            />
          </div>
        </button>
      </div>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="mobile-nav"
            id="mobile-menu"
            ref={menuRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-40 bg-[var(--color-background)] lg:hidden pt-24 px-6 flex flex-col gap-8 h-screen w-full overflow-hidden"
            style={{ backgroundColor: 'var(--color-background)' }} // Fallback
          >
            <nav aria-label="Mobile" className="flex flex-col gap-6">
              {navLinks.map((link, i) => (
                <motion.div
                  key={link.href}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.1 }}
                >
                  <Link
                    href={link.href}
                    aria-current={isCurrent(link.href) ? 'page' : undefined}
                    onClick={() => setIsOpen(false)}
                    className="text-3xl font-bold text-gray-900 active:text-accent"
                  >
                    {link.label}
                  </Link>
                </motion.div>
              ))}
            </nav>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="mt-auto mb-12"
            >
              <Link
                href="/submit"
                onClick={() => setIsOpen(false)}
                className="block w-full py-5 rounded-2xl bg-accent text-white text-center text-xl font-bold shadow-lg shadow-accent/20 active:scale-[0.98] transition-transform"
              >
                Share Your Story
              </Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
