"""
AgentDefinition — shared container for a Gemini Live agent config.

Each agent module creates one AgentDefinition instance and exports it.
The router imports it and uses it to configure the Gemini Live session.
"""
from dataclasses import dataclass, field


@dataclass
class AgentDefinition:
    name:           str          # e.g. "guest", "admin", "kitchen"
    persona_name:   str          # displayed name, e.g. "Mira"
    voice:          str          # Gemini voice name
    model:          str          # Gemini model ID
    tools:          list         # Gemini function_declarations
    system_prompt_template: str  # receives **context dict at render time

    def build_system_prompt(self, **context) -> str:
        """Render system prompt with runtime context (hotel name, room, etc.)"""
        try:
            return self.system_prompt_template.format(**context)
        except KeyError:
            return self.system_prompt_template

    def gemini_live_config(self, system_prompt: str, vad_start_sensitivity: str = "START_SENSITIVITY_HIGH") -> dict:
        """Build the config dict for genai.live.connect() with full-duplex VAD & native transcriptions."""
        thinking_cfg = (
            {"thinking_level": "MINIMAL"}
            if self.model.startswith("gemini-4")
            else {"thinking_budget": 0}
        )
        return {
            "response_modalities": ["AUDIO"],
            "speech_config": {
                "voice_config": {
                    "prebuilt_voice_config": {"voice_name": self.voice}
                }
            },
            "thinking_config": thinking_cfg,
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "tools": self.tools if self.tools else [],
            "input_audio_transcription": {},
            "output_audio_transcription": {},
            "context_window_compression": {"sliding_window": {}},
            "realtime_input_config": {
                "automatic_activity_detection": {
                    "disabled": False,
                    "start_of_speech_sensitivity": vad_start_sensitivity,
                    "end_of_speech_sensitivity": "END_SENSITIVITY_HIGH",
                    "prefix_padding_ms": 100,
                    "silence_duration_ms": 200,
                },
                "activity_handling": "START_OF_ACTIVITY_INTERRUPTS",
            },
        }
