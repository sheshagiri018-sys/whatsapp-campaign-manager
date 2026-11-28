import { Component } from 'react';

/** Shows a friendly message instead of a blank screen if something unexpected breaks. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Unexpected error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto mt-16 max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-card">
        <h2 className="text-lg font-semibold text-slate-900">Something went wrong</h2>
        <p className="mt-2 text-sm text-slate-600">
          This page could not be shown. Your saved customers and campaigns are safe. Please reload the page.
        </p>
        <button type="button" className="btn-primary mt-5" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </div>
    );
  }
}
