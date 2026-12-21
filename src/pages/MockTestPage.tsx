import React from 'react';
import { useParams } from 'react-router-dom';
import { MockTestRunner } from '../components/rag/MockTestRunner';

export const MockTestPage: React.FC = () => {
  const { testId = '' } = useParams<{ testId: string }>();

  return (
    <div className="min-h-dvh bg-slate-100 dark:bg-[#08090B] text-slate-900 dark:text-[#F8FAFC] transition-colors">
      <MockTestRunner testId={testId} />
    </div>
  );
};
