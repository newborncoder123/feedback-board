variable "region" {
  description = "AWS region, given by the runner."
  type        = string
}

variable "environment" {
  description = "Environment name, given by the runner."
  type        = string
}

variable "repo_url" {
  description = "Public Git repository the server clones."
  type        = string
  default     = "https://github.com/newborncoder123/feedback-board.git"
}

variable "branch" {
  description = "Branch the server follows."
  type        = string
  default     = "staging"
}
