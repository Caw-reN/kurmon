import './student-pages.css';

export default function StudentPageHeader({ title, children }) {
  return (
    <header className="student-page-heading">
      <h1>{title}</h1>
      {children && <div className="student-page-heading-actions">{children}</div>}
    </header>
  );
}
