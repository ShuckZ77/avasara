import { Link } from 'react-router-dom'
import { GuideLayout } from './GuideLayout'

/** Keep this page modest: appointment times only. No compliance claims (DPDP, Telemedicine Guidelines, HIPAA). */
export function DoctorsAndClinics() {
  return (
    <GuideLayout
      path="/guides/doctors-and-clinics"
      title="A simple appointment link for doctors and small clinics"
      answer="Patients choose a free time for a visit, a phone call or a video call, and it appears in your Google Calendar. Avasara handles the appointment time only. It is not a medical records or telemedicine system."
    >
      <h2>Where it fits</h2>
      <ul>
        <li>A doctor, dentist, physiotherapist, therapist or dietitian who manages their own calendar.</li>
        <li>A small clinic where each practitioner has their own link.</li>
      </ul>

      <h2>A setup to start from</h2>
      <ul>
        <li><b>Clinic visit, 15 minutes, in person.</b> Add the address under “Where do you meet?”. Only people who book see it.</li>
        <li><b>Follow-up by phone, 10 minutes.</b> The patient must leave a number, and you call them.</li>
        <li><b>Video consultation, 20 minutes, on Google Meet.</b></li>
        <li>Add a break after each appointment, a minimum notice and a daily limit.</li>
      </ul>

      <h2>Keep health details out of the booking</h2>
      <p>The booking form has an optional notes box. Ask patients not to write symptoms, test results or diagnoses there. Use a neutral title such as “Consultation”, because it appears in the calendar invite. A line like this in the description helps:</p>
      <blockquote>Please don’t share medical details here. We’ll discuss them during the appointment. In an emergency, call your local emergency number.</blockquote>

      <h2>What Avasara is not for</h2>
      <ul>
        <li>Medical records, prescriptions, reports or billing.</li>
        <li>Emergencies or urgent care.</li>
        <li>Walk-in queues or token numbers.</li>
        <li>Hospitals that need shared reception desks, staff roles, audit logs or a signed data-processing agreement. We don’t offer these.</li>
      </ul>

      <h2>Your responsibilities</h2>
      <p>You decide whether Avasara suits your practice. Rules on patient privacy and online consultation still apply to you, such as India’s Digital Personal Data Protection Act and Telemedicine Practice Guidelines, or HIPAA in the United States. Avasara does not claim to be certified under any of them. Our <Link to="/privacy">Privacy Policy</Link> explains what we store and where.</p>
    </GuideLayout>
  )
}
