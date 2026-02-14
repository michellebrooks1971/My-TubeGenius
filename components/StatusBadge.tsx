import React from 'react';

interface StatusBadgeProps {
  status: 'idle' | 'generating' | 'complete' | 'error';
  type: 'Image' | 'Video';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, type }) => {
  if (status === 'generating') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-900/50 text-blue-200 border border-blue-800 animate-pulse">
        Generating {type}...
      </span>
    );
  }
  
  if (status === 'complete') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-900/50 text-green-200 border border-green-800">
        Ready
      </span>
    );
  }

  if (status === 'error') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-900/50 text-red-200 border border-red-800">
        Error
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-app-cardBorder text-gray-400 border border-gray-700">
      {type} Asset
    </span>
  );
};