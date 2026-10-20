
import type { ReactNode } from "react";

type AnalyticsPanelProps = {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
};

export default function AnalyticsPanel({
  title,
  description,
  children,
  action,
  className = "",
}: AnalyticsPanelProps) {
  return (
    <section
      className={`pr-card min-w-0 p-5 sm:p-6 ${className}`}
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="pr-section-title">
            {title}
          </h2>

          {description && (
            <p className="pr-section-description mt-1">
              {description}
            </p>
          )}
        </div>

        {action}
      </div>

      {children}
    </section>
  );
}
