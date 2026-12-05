import App from './App'
import { AuthProvider } from './AuthProvider'

export default function AuthenticatedApp() {
  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  )
}
