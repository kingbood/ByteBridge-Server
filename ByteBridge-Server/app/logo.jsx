import React from "react";
export default function Logo() {
  return (
    <svg viewBox="0 0 100 74" className="logo" aria-label="BB">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M1 1H25A20 20 0 0 1 39 36A21 21 0 0 1 25 73H1ZM52 1H77A20 20 0 0 1 90 36A21 21 0 0 1 77 73H52ZM62 11V31H77A10 10 0 0 0 77 11ZM62 42V63H77A10.5 10.5 0 0 0 77 42Z"
      />
      {[21, 53].map((y) => (
        <g key={y} transform={"translate(23 " + y + ")"}>
          <circle r="15" fill="white" />
          <g className="spin" fill="currentColor">
            {[0, 60, 120, 180, 240, 300].map((i) => (
              <path
                key={i}
                transform={"rotate(" + i + ")"}
                d="M-1 -4 Q4 -8 -3 -12.8 Q2 -14 7 -11 Q9 -5 3 -3Z"
              />
            ))}
            <circle r="3.6" />
          </g>
        </g>
      ))}
    </svg>
  );
}
