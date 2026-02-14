import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export const Input: React.FC<InputProps> = ({ label, className = '', ...props }) => {
  return (
    <div className="flex flex-col gap-2 w-full">
      <label className="text-sm font-semibold text-app-muted uppercase tracking-wider">{label}</label>
      <input 
        className={`bg-app-card border border-app-cardBorder rounded-xl p-4 text-white placeholder-gray-500 focus:outline-none focus:border-app-primary focus:ring-1 focus:ring-app-primary transition-all ${className}`}
        {...props}
      />
    </div>
  );
};

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
}

export const TextArea: React.FC<TextAreaProps> = ({ label, className = '', ...props }) => {
  return (
    <div className="flex flex-col gap-2 w-full h-full">
      <label className="text-sm font-semibold text-app-muted uppercase tracking-wider">{label}</label>
      <textarea 
        className={`bg-app-card border border-app-cardBorder rounded-xl p-4 text-white placeholder-gray-500 focus:outline-none focus:border-app-primary focus:ring-1 focus:ring-app-primary transition-all resize-none ${className}`}
        {...props}
      />
    </div>
  );
};