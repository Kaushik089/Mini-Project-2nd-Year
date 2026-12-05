import { useTheme } from '../context/ThemeContext';

export default function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light appearance' : 'Switch to dark appearance'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`theme-toggle ${isDark ? 'is-dark' : 'is-light'}`}
      onClick={toggleTheme}
    >
      <span className="tt-thumb" aria-hidden="true">
        <svg className="tt-icon tt-icon-sun" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M12 2.75V4.5M12 19.5V21.25M4.5 12H2.75M21.25 12H19.5M5.46 5.46L6.7 6.7M17.3 17.3L18.54 18.54M18.54 5.46L17.3 6.7M6.7 17.3L5.46 18.54"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>

        <svg className="tt-icon tt-icon-moon" viewBox="0 0 24 24" fill="none">
          <path
            d="M20.2 14.35A8.2 8.2 0 0 1 9.65 3.8a8.45 8.45 0 1 0 10.55 10.55Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
