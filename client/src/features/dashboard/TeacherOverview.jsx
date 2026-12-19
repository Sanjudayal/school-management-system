import { CalendarCheck, Users } from 'lucide-react';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';

export default function TeacherOverview() {
  return (
    <div>
      <header className="mb-6">
        <p className="text-sm text-muted">Teacher overview</p>
        <h2 className="mt-1 text-xl font-bold text-ink">Your workspace</h2>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { label: 'Assigned classes', icon: Users },
          { label: 'Attendance', icon: CalendarCheck },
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
        <EmptyState
          title="Assigned class data is not available yet"
          description="Class assignments and attendance workflows will appear when the academic and attendance modules are implemented."
        />
      </Card>
    </div>
  );
}
