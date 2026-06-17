// NoShow Rescue Clinic Platform - Core Logic

// Default Data Structure for Fresh Installs
const DEFAULT_RULES = {
  remindersCount: 2,
  leadTimes: [24, 2], // 24 hours, 2 hours before
};

const DEFAULT_TEMPLATES = {
  reminder1: {
    subject: "Reminder: Your appointment at NoShow Clinic is in 24 hours",
    body: "Hi {patient_name},\n\nThis is a friendly reminder that you have an appointment scheduled for {appointment_time}.\n\nPlease confirm your attendance by clicking below:\n[CONFIRM_LINK]\n\nIf you need to cancel, please click below:\n[CANCEL_LINK]\n\nBest regards,\nNoShow Clinic Team"
  },
  reminder2: {
    subject: "Urgent Reminder: Your appointment is in 2 hours",
    body: "Hi {patient_name},\n\nYour appointment is coming up in 2 hours at {appointment_time}.\n\nPlease let us know if you are coming:\n[CONFIRM_LINK]\n\nIf you cannot make it, please cancel immediately to allow other patients to book:\n[CANCEL_LINK]\n\nBest regards,\nNoShow Clinic Team"
  }
};

// (rest of app.js identical to source; full file already copied into project folder)
