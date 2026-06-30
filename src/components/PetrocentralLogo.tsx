/**
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface PetrocentralLogoProps {
  className?: string;
  iconOnly?: boolean; // Retained for compatibility
}

export default function PetrocentralLogo({ className = 'h-12 w-auto', iconOnly = true }: PetrocentralLogoProps) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 100 100" 
      className={className}
      style={{ objectFit: 'contain', maxWidth: '100%', height: 'auto', display: 'inline-block' }}
      id="petrocentral-logo-square-icon"
    >
      {/* Background square fills exactly 0 0 100 100 */}
      <rect x="0" y="0" width="100" height="100" fill="#1E40FF" />
      
      {/* Diagonal Corner Lines starting from exact edges */}
      <line x1="0" y1="0" x2="31" y2="31" stroke="white" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="100" y1="0" x2="69" y2="31" stroke="white" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="0" y1="100" x2="31" y2="69" stroke="white" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="100" y1="100" x2="69" y2="69" stroke="white" strokeWidth="4.5" strokeLinecap="round" />
      
      {/* 2x2 White Grid in the center */}
      <rect x="34" y="34" width="13" height="13" fill="white" />
      <rect x="53" y="34" width="13" height="13" fill="white" />
      <rect x="34" y="53" width="13" height="13" fill="white" />
      <rect x="53" y="53" width="13" height="13" fill="white" />
    </svg>
  );
}
