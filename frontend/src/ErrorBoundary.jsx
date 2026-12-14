import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed:false }; }
  static getDerivedStateFromError() { return { failed:true }; }
  componentDidCatch(error) { if (import.meta.env.DEV) console.error('CARTZEN page error:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="page-wrap error-boundary" role="alert"><span className="eyebrow">A LITTLE DETOUR</span><h1>This page hit a snag.</h1><p>Your account and shop data are safe. Reload the page or return to the homepage.</p><div><button className="btn-primary" onClick={()=>window.location.reload()}>Reload page</button><a className="btn-secondary" href="/">Go to homepage</a></div></main>;
  }
}
