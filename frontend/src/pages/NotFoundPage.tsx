import { Link } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.15em] text-muted">404</p>
        <h1 className="mt-2 font-editorial text-5xl font-medium tracking-[-0.035em] text-ink">
          Page not found
        </h1>
        <p className="mt-3 text-sm text-muted">
          The room or page you were looking for doesn&apos;t exist.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/">
            <Button variant="primary">Go home</Button>
          </Link>
          <Link to="/explore">
            <Button variant="outline">Explore hobbies</Button>
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
