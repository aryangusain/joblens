import { BellRing, ListChecks, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { Navbar } from '@/components/layout/Navbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { ApplicationStatus } from '@/features/applications/applicationStatus';
import { StatusBadge } from '@/features/applications/StatusBadge';
import { usePageTitle } from '@/lib/usePageTitle';

const features = [
  {
    icon: ListChecks,
    title: 'One clear pipeline',
    description:
      'Move each application from wishlist to offer, and keep a dated history of every change.',
  },
  {
    icon: BellRing,
    title: 'Follow-up reminders',
    description: 'Pick a date and time, and get an email when it is time to follow up.',
  },
  {
    icon: Sparkles,
    title: 'AI job analysis',
    description: 'Compare a job description with your resume before you apply.',
  },
];

const exampleHistory: { status: ApplicationStatus; date: string }[] = [
  { status: 'INTERVIEW', date: '14 May' },
  { status: 'OA', date: '6 May' },
  { status: 'APPLIED', date: '1 May' },
];

export function LandingPage() {
  usePageTitle('Job application tracker');

  return (
    <>
      <Navbar
        actions={
          <>
            <Button asChild variant="ghost" size="lg">
              <Link to="/login">Log in</Link>
            </Button>
            <Button asChild size="lg">
              <Link to="/signup">Sign up</Link>
            </Button>
          </>
        }
      />
      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl px-4 outline-none">
        <Hero />
        <Features />
      </main>
      <Separator />
      <footer className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted-foreground">
        JobLens, a job application tracker
      </footer>
    </>
  );
}

function Hero() {
  return (
    <section className="grid items-center gap-10 py-12 md:grid-cols-2 md:py-20">
      <div className="flex flex-col items-start gap-5">
        <h1 className="text-4xl font-bold tracking-tight text-balance md:text-5xl">
          Keep every job application on track
        </h1>
        <p className="text-lg text-muted-foreground">
          See where each application stands, remember to follow up, and check how well a job matches
          your resume.
        </p>
        <Button asChild className="h-11 px-6 text-base">
          <Link to="/signup">Get started</Link>
        </Button>
      </div>
      <ExampleApplication />
    </section>
  );
}

function ExampleApplication() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Backend Engineer</CardTitle>
        <CardDescription>Acme Corp</CardDescription>
        <CardAction>
          <Badge variant="outline">Example</Badge>
        </CardAction>
      </CardHeader>
      <Separator />
      <CardContent>
        <ul className="flex flex-col gap-3">
          {exampleHistory.map((event) => (
            <li key={event.status} className="flex items-center justify-between">
              <StatusBadge status={event.status} />
              <span className="text-muted-foreground">{event.date}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Features() {
  return (
    <section aria-labelledby="features-title" className="pb-16">
      <h2 id="features-title" className="mb-6 text-2xl font-bold">
        What JobLens does
      </h2>
      <div className="grid gap-4 md:grid-cols-3">
        {features.map(({ icon: Icon, title, description }) => (
          <Card key={title}>
            <CardHeader>
              <Icon className="mb-2 size-6 text-primary" aria-hidden="true" />
              <CardTitle>
                <h3>{title}</h3>
              </CardTitle>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
    </section>
  );
}
