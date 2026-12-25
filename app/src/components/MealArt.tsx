import type { MealSlot } from '../lib/db'

/** Illustrated meal icons in the style of the food bowl: sunrise, midday sun, moon, cookie. */
export function MealArt({ meal }: { meal: MealSlot }) {
  const sun = (
    <linearGradient id={`me-sun-${meal}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#FFE58A" />
      <stop offset="1" stopColor="#FF9F1C" />
    </linearGradient>
  )
  if (meal === 'breakfast')
    return (
      <svg className="art a-rise" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <defs>
          {sun}
          <linearGradient id="me-hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFB48A" />
            <stop offset="1" stopColor="#EE6A3C" />
          </linearGradient>
          <clipPath id="me-sky">
            <path d="M0 0h36v24H0z" />
          </clipPath>
        </defs>
        <g clipPath="url(#me-sky)">
          <g className="a-sun">
            <path d="M18 4v4M6.3 9.300l2.9 2.900M29.7 9.300l-2.9 2.900M2.5 20.500h3.600M29.9 20.500h3.6" stroke="#FFC23D" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="18" cy="21.5" r="8.5" fill="url(#me-sun-breakfast)" />
            <path d="M12.8 19.500a5.8 5.8 0 0 1 4-3.8" stroke="#fff" strokeOpacity=".75" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </g>
        </g>
        <rect x="2" y="23" width="32" height="4.6" rx="2.3" fill="url(#me-hill)" />
        <rect x="8" y="30" width="20" height="3.6" rx="1.8" fill="#EE6A3C" fillOpacity=".55" />
      </svg>
    )
  if (meal === 'lunch')
    return (
      <svg className="art a-turn" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <defs>{sun}</defs>
        <g stroke="#FFC23D" strokeWidth="3" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <path key={a} d="M18 3v3.4" transform={`rotate(${a} 18 18)`} />
          ))}
        </g>
        <circle cx="18" cy="18" r="8.5" fill="url(#me-sun-lunch)" />
        <path d="M12.8 16.500a5.8 5.8 0 0 1 4-3.8" stroke="#fff" strokeOpacity=".75" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </svg>
    )
  if (meal === 'dinner')
    return (
      <svg className="art a-wheat" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <defs>
          <linearGradient id="me-moon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#E3DAFF" />
            <stop offset="1" stopColor="#8E78F5" />
          </linearGradient>
        </defs>
        <path d="M15.5 4.200c.9-.3 1.7.7 1.2 1.500a11.5 11.5 0 0 0 14.3 16.600c.9-.4 1.8.5 1.4 1.400A14.6 14.6 0 1 1 15.5 4.200z" fill="url(#me-moon)" />
        <path d="M7.2 20.500a10.5 10.5 0 0 1 3.3-9" stroke="#fff" strokeOpacity=".75" strokeWidth="1.7" fill="none" strokeLinecap="round" />
        <path d="M26.5 5l1.1 2.9 2.9 1.1-2.9 1.1-1.1 2.9-1.1-2.9-2.9-1.1 2.9-1.100z" fill="#FFD86B" />
      </svg>
    )
  return (
    <svg className="art a-tick" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
      <defs>
        <linearGradient id="me-cookie" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F4C48A" />
          <stop offset="1" stopColor="#C57A35" />
        </linearGradient>
      </defs>
      <path d="M19.5 4.200a14 14 0 1 0 12.3 12.6 4.6 4.6 0 0 1-5.7-3.9 5 5 0 0 1-5.6-5.6 4.3 4.3 0 0 1-1-3.100z" fill="url(#me-cookie)" />
      <g fill="#6B3A17">
        <circle cx="13" cy="14" r="2.2" />
        <circle cx="20.5" cy="18" r="1.9" />
        <circle cx="12" cy="22.5" r="1.9" />
        <circle cx="19.5" cy="26" r="2.2" />
        <circle cx="26" cy="21.5" r="1.6" />
      </g>
      <path d="M7 16.500a11 11 0 0 1 4.5-7" stroke="#fff" strokeOpacity=".6" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="29" cy="8" r="1.7" fill="#E0A05C" />
    </svg>
  )
}
