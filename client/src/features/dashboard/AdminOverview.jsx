import { CalendarDays, GraduationCap, Users, WalletCards } from 'lucide-react';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';

export default function AdminOverview() {
  return (
    <div>
      <header className="mb-6">
        <p className="text-sm text-muted">Administrator overview</p>
        <h2 className="mt-1 text-xl font-bold text-ink">Daily operations</h2>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Students', icon: GraduationCap },
          { label: 'Teachers', icon: Users },
          { label: 'Attendance', icon: CalendarDays },
          { label: 'Fee records', icon: WalletCards },
        ].map(({ label, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-muted">{label}</p>
              <Icon size={18} className="text-primary" />
            </div>
            <p className="mt-5 text-sm text-muted">Pending data</p>
          </Card>
        ))}
      </div>
      <Card className="mt-6 p-6">
        <h3 className="text-sm font-bold text-ink">School operations</h3>
        <div className="mt-4">
          <EmptyState
            title="Dashboard data is not available yet"
            description="Student, staff, attendance and fee summaries will appear after the Phase 5 business APIs are implemented."
          />
        </div>
      </Card>
    </div>
  );
}
