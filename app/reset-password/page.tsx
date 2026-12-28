import type {Metadata} from 'next'
import ResetForm from './reset-form'

export const metadata:Metadata={
  title:'Password · Esquisse',robots:{index:false,follow:false},referrer:'no-referrer'
}

export default function ResetPassword(){return <ResetForm/>}
